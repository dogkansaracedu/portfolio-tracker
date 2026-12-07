/** The OAuth consent screen: where Supabase Auth sends the browser when an
 *  MCP client (e.g. Claude) asks to connect to the portfolio. */

export const OAUTH_CONSENT_ROUTE = "/oauth/consent"

/** Query parameter Supabase Auth appends to the consent URL. */
export const OAUTH_AUTHORIZATION_ID_PARAM = "authorization_id"

export const OAUTH_COPY = {
  title: (clientName: string) => `Connect ${clientName}`,
  description:
    "It will be able to read your portfolio and add transactions to it. You confirm each write in the chat.",
  signedInAs: (email: string) => `Signed in as ${email}`,
  allow: "Allow",
  deny: "Deny",
  loading: "Loading request…",
  missingId: "This link is incomplete. Start the connection again from the app you are connecting.",
  genericError: "Something went wrong. Start the connection again from the app you are connecting.",
  unknownClient: "this app",
} as const
