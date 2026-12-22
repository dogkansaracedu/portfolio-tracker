package dev.portfolio.widget.widget

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SparklineTest {
    @Test fun placesPointsByTimeAndPrice() {
        val line = listOf(listOf(0.0, 10.0), listOf(25.0, 20.0), listOf(100.0, 15.0))
        assertEquals(listOf(0f to 10f, 25f to 0f, 100f to 5f), linePoints(line, 100f, 10f))
    }

    @Test fun aFlatPriceRunsThroughTheMiddle() {
        assertEquals(listOf(0f to 5f, 8f to 5f), linePoints(listOf(listOf(1.0, 3.0), listOf(2.0, 3.0)), 8f, 10f))
    }

    @Test fun nothingToDrawBelowTwoPoints() {
        assertTrue(linePoints(emptyList(), 8f, 10f).isEmpty())
        assertTrue(linePoints(listOf(listOf(1.0, 3.0)), 8f, 10f).isEmpty())
    }
}
