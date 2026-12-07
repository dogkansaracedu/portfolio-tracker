import { useEffect, useState } from "react"
import { useSearchParams } from "react-router"
import { supabase } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import {
  OAUTH_AUTHORIZATION_ID_PARAM,
  OAUTH_COPY,
} from "@/lib/constants/oauth"

type Request = { clientName: string; email: string }

export default function OAuthConsentPage() {
  const [params] = useSearchParams()
  const authorizationId = params.get(OAUTH_AUTHORIZATION_ID_PARAM)

  const [request, setRequest] = useState<Request | null>(null)
  const [error, setError] = useState<string | null>(
    authorizationId ? null : OAUTH_COPY.missingId,
  )
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!authorizationId) return
    let cancelled = false
    supabase.auth.oauth.getAuthorizationDetails(authorizationId).then(({ data, error }) => {
      if (cancelled) return
      if (error || !data) {
        setError(error?.message ?? OAUTH_COPY.genericError)
      } else if ("redirect_url" in data) {
        // Already approved earlier: Supabase hands back the redirect directly.
        window.location.assign(data.redirect_url)
      } else {
        setRequest({
          clientName: data.client.name || OAUTH_COPY.unknownClient,
          email: data.user.email,
        })
      }
    })
    return () => {
      cancelled = true
    }
  }, [authorizationId])

  async function decide(approve: boolean) {
    if (!authorizationId) return
    setBusy(true)
    setError(null)
    const opts = { skipBrowserRedirect: true }
    const { data, error } = approve
      ? await supabase.auth.oauth.approveAuthorization(authorizationId, opts)
      : await supabase.auth.oauth.denyAuthorization(authorizationId, opts)
    if (error || !data) {
      setError(error?.message ?? OAUTH_COPY.genericError)
      setBusy(false)
      return
    }
    window.location.assign(data.redirect_url)
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl font-bold">
            {request ? OAUTH_COPY.title(request.clientName) : OAUTH_COPY.loading}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {error && (
            <div className="rounded-md bg-destructive/10 p-3 text-destructive">{error}</div>
          )}
          {request && (
            <>
              <p>{OAUTH_COPY.description}</p>
              <p className="text-muted-foreground">{OAUTH_COPY.signedInAs(request.email)}</p>
            </>
          )}
        </CardContent>
        {request && (
          <CardFooter className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button className="w-full sm:flex-1" disabled={busy} onClick={() => decide(true)}>
              {OAUTH_COPY.allow}
            </Button>
            <Button
              variant="outline"
              className="w-full sm:flex-1"
              disabled={busy}
              onClick={() => decide(false)}
            >
              {OAUTH_COPY.deny}
            </Button>
          </CardFooter>
        )}
      </Card>
    </div>
  )
}
