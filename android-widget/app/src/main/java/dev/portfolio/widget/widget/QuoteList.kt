package dev.portfolio.widget.widget

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.Action
import androidx.glance.action.clickable
import androidx.glance.appwidget.CircularProgressIndicator
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import dev.portfolio.widget.R
import dev.portfolio.widget.data.Asset
import dev.portfolio.widget.data.CacheState
import dev.portfolio.widget.data.WatchItem
import dev.portfolio.widget.format.Fmt

/** One row of a quote list: what Assets and Watchlist both show. */
data class Quote(
    val ticker: String,
    val name: String?,
    val price: Double?,
    val priceCurrency: String?,
    val changePct: Double?,
    val stale: Boolean,
    val line: List<List<Double>> = emptyList(),
)

fun Asset.toQuote() = Quote(Fmt.ticker(ticker), name, price, priceCurrency, changePct, stale)
fun WatchItem.toQuote() = Quote(Fmt.ticker(ticker), name, price, priceCurrency, changePct, stale, line)

/** Below this width a row is ticker, price and change only. */
private val WIDE = 300.dp
private val LINE_WIDTH = 80.dp
private val LINE_HEIGHT = 20.dp
/** Fixed in a wide row, so the lines stand under each other. */
private val PRICE_WIDTH = 74.dp
private val CHANGE_WIDTH = 52.dp

/**
 * Scrollable quote list, shared by the list widgets so they look and behave the same; [tap] is
 * where rows and the empty body lead. The data time and refresh are its last row: every line of
 * the widget goes to quotes. A failed refresh is pinned under the list instead.
 */
@Composable
fun QuoteListContent(
    state: CacheState,
    quotes: List<Quote>,
    emptyText: String,
    tap: Action,
    pwaPath: String = "",
) {
    if (state.blocker() != null) {
        MessageState(state, pwaPath)
        return
    }
    val pinned = quotes.isEmpty() || state.failed
    WidgetSurface(GlanceModifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
        Column(modifier = GlanceModifier.fillMaxSize()) {
            if (quotes.isEmpty()) {
                Box(
                    modifier = GlanceModifier.defaultWeight().fillMaxWidth().clickable(tap),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        emptyText,
                        maxLines = 2,
                        style = TextStyle(color = Palette.muted, fontSize = 13.sp, textAlign = TextAlign.Center),
                    )
                }
            } else {
                LazyColumn(modifier = GlanceModifier.defaultWeight().fillMaxWidth()) {
                    items(quotes, itemId = { it.ticker.hashCode().toLong() }) { q -> QuoteRow(q, tap) }
                    if (!pinned) item { StatusRow(state) }
                }
            }
            if (pinned) StatusRow(state)
        }
    }
}

@Composable
private fun QuoteRow(q: Quote, tap: Action) {
    val wide = LocalSize.current.width >= WIDE
    val main = if (q.stale) Palette.muted else Palette.text
    val sign = if (q.stale) Fmt.Sign.FLAT else Fmt.sign(q.changePct, 1)
    val density = LocalContext.current.resources.displayMetrics.density.coerceAtMost(2.5f)
    val line = if (!wide) null else sparkline(
        q.line,
        (LINE_WIDTH.value * density).toInt(),
        (LINE_HEIGHT.value * density).toInt(),
        1.5f * density,
    )
    Row(
        modifier = GlanceModifier.fillMaxWidth().height(32.dp).clickable(tap),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(modifier = GlanceModifier.defaultWeight(), verticalAlignment = Alignment.CenterVertically) {
            Text(
                q.ticker,
                maxLines = 1,
                style = TextStyle(color = main, fontSize = 15.sp, fontWeight = FontWeight.Medium),
            )
            // The line takes the name's place: a followed ticker is known.
            val name = q.name?.takeIf { it.isNotBlank() && !it.equals(q.ticker, ignoreCase = true) }
            if (wide && line == null && name != null) {
                Spacer(GlanceModifier.width(6.dp))
                Text(name, maxLines = 1, style = TextStyle(color = Palette.muted, fontSize = 12.sp))
            }
        }
        if (line != null) {
            Spacer(GlanceModifier.width(8.dp))
            Image(
                provider = ImageProvider(line),
                contentDescription = null,
                colorFilter = ColorFilter.tint(Palette.muted),
                modifier = GlanceModifier.width(LINE_WIDTH).height(LINE_HEIGHT),
            )
        }
        Spacer(GlanceModifier.width(8.dp))
        Text(
            q.price?.let { Fmt.price(it, q.priceCurrency) } ?: "–",
            maxLines = 1,
            style = TextStyle(
                color = main, fontSize = 15.sp, fontWeight = FontWeight.Medium, textAlign = TextAlign.End,
            ),
            modifier = if (line != null) GlanceModifier.width(PRICE_WIDTH) else GlanceModifier,
        )
        Text(
            q.changePct?.let { Fmt.signedPct(it) } ?: "–",
            maxLines = 1,
            style = TextStyle(
                color = signColor(sign), fontSize = 13.sp, fontWeight = FontWeight.Medium,
                textAlign = TextAlign.End,
            ),
            modifier = GlanceModifier.width(CHANGE_WIDTH),
        )
    }
}

/** When the prices are from; a tap anywhere on it refreshes. */
@Composable
private fun StatusRow(state: CacheState) {
    val color = if (state.failed) Palette.down else Palette.muted
    val time = state.dataTime()?.let { Fmt.timeLabel(it) }
    Row(
        modifier = GlanceModifier.fillMaxWidth().height(36.dp).clickable(refreshAction()),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            listOfNotNull(time, if (state.failed) "not updated" else null).joinToString(" · "),
            maxLines = 1,
            style = TextStyle(color = color, fontSize = 12.sp),
            modifier = GlanceModifier.defaultWeight(),
        )
        if (state.refreshing) {
            CircularProgressIndicator(modifier = GlanceModifier.size(16.dp), color = Palette.muted)
        } else {
            Image(
                provider = ImageProvider(R.drawable.ic_refresh),
                contentDescription = "Refresh",
                colorFilter = ColorFilter.tint(color),
                modifier = GlanceModifier.size(18.dp),
            )
        }
    }
}
