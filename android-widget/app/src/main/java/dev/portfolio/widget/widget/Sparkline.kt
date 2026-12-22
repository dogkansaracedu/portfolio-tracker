package dev.portfolio.widget.widget

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path

/** A price over time, scaled to a box: x by time, y by price, 0,0 at the top left. */
fun linePoints(line: List<List<Double>>, width: Float, height: Float): List<Pair<Float, Float>> {
    val points = line.filter { it.size >= 2 }
    if (points.size < 2) return emptyList()
    val start = points.first()[0]
    val span = (points.last()[0] - start).takeIf { it > 0 } ?: return emptyList()
    val low = points.minOf { it[1] }
    val range = points.maxOf { it[1] } - low
    return points.map { (at, price) ->
        val y = if (range > 0) 1 - (price - low) / range else 0.5
        ((at - start) / span * width).toFloat() to (y * height).toFloat()
    }
}

/**
 * The line as an alpha mask, for the caller to tint: one picture serves day and night, and a
 * long list stays small enough to hand to the launcher.
 */
fun sparkline(line: List<List<Double>>, widthPx: Int, heightPx: Int, strokePx: Float): Bitmap? {
    val inset = strokePx
    val points = linePoints(line, widthPx - 2 * inset, heightPx - 2 * inset)
    if (points.isEmpty()) return null
    val path = Path()
    points.forEachIndexed { i, (x, y) ->
        if (i == 0) path.moveTo(x + inset, y + inset) else path.lineTo(x + inset, y + inset)
    }
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = strokePx
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    return Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ALPHA_8)
        .also { Canvas(it).drawPath(path, paint) }
}
