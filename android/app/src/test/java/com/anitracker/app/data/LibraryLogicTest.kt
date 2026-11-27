package com.anitracker.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/**
 * JVM unit tests for the pure library rules (no Android dependencies).
 *
 * NOTE: these mirror the web app's TypeScript test-suite logic, but — unlike
 * the web tests, which pass 65/65 — they have NOT been executed yet in this
 * environment (no JDK/Gradle toolchain available). Treat them as a safety net
 * for the first real build: `gradle :app:testDebugUnitTest`.
 */
class LibraryLogicTest {

    private val t0: Instant = Instant.parse("2026-01-05T10:15:30Z")

    private fun entry(status: TrackingStatus = TrackingStatus.PLANNED): LibraryEntry =
        createEntry(status, now = t0)

    @Test
    fun `createEntry starts at zero progress`() {
        val e = entry()
        assertEquals(0, e.episodesWatched)
        assertFalse(e.isFavorite)
        assertEquals(0, e.rewatchCount)
        assertNull(e.userRating)
    }

    @Test
    fun `createEntry as WATCHING stamps startedOn`() {
        val e = createEntry(TrackingStatus.WATCHING, now = t0)
        assertEquals("2026-01-05", e.startedOn)
        assertNull(e.completedOn)
    }

    @Test
    fun `createEntry as COMPLETED stamps completedOn`() {
        val e = createEntry(TrackingStatus.COMPLETED, now = t0)
        assertNull(e.startedOn)
        assertEquals("2026-01-05", e.completedOn)
    }

    @Test
    fun `first transition to WATCHING sets startedOn once and keeps it`() {
        var e = entry(TrackingStatus.PLANNED)
        e = applyStatus(e, TrackingStatus.WATCHING, today = "2026-02-01", now = "2026-02-01T00:00:00Z")
        assertEquals("2026-02-01", e.startedOn)
        e = applyStatus(e, TrackingStatus.ON_HOLD, today = "2026-02-05", now = "2026-02-05T00:00:00Z")
        e = applyStatus(e, TrackingStatus.WATCHING, today = "2026-03-01", now = "2026-03-01T00:00:00Z")
        assertEquals("2026-02-01", e.startedOn)
    }

    @Test
    fun `transition to COMPLETED sets completedOn once and keeps it`() {
        var e = createEntry(TrackingStatus.WATCHING, now = t0)
        e = applyStatus(e, TrackingStatus.COMPLETED, today = "2026-02-10", now = "2026-02-10T00:00:00Z")
        assertEquals("2026-02-10", e.completedOn)
        e = applyStatus(e, TrackingStatus.WATCHING, today = "2026-02-11", now = "2026-02-11T00:00:00Z")
        e = applyStatus(e, TrackingStatus.COMPLETED, today = "2026-04-01", now = "2026-04-01T00:00:00Z")
        assertEquals("2026-02-10", e.completedOn)
    }

    @Test
    fun `status changes never erase user data`() {
        var e = entry(TrackingStatus.WATCHING).copy(
            episodesWatched = 7,
            userRating = 9,
            isFavorite = true,
            notes = "love it",
            tags = listOf("fight", "classic"),
            rewatchCount = 1,
        )
        e = applyStatus(e, TrackingStatus.DROPPED, today = "2026-02-01", now = "2026-02-01T00:00:00Z")
        assertEquals(7, e.episodesWatched)
        assertEquals(9, e.userRating)
        assertTrue(e.isFavorite)
        assertEquals("love it", e.notes)
        assertEquals(listOf("fight", "classic"), e.tags)
        assertEquals(1, e.rewatchCount)
    }

    @Test
    fun `completion raises progress to known catalog total but never lowers it`() {
        val behind = entry().copy(episodesWatched = 3)
        val (raised, raisedTo) = applyCompletionProgress(behind, 12)
        assertEquals(12, raised.episodesWatched)
        assertEquals(12, raisedTo)

        val ahead = entry().copy(episodesWatched = 13)
        val (kept, raisedTo2) = applyCompletionProgress(ahead, 12)
        assertEquals(13, kept.episodesWatched)
        assertNull(raisedTo2)

        val unknownTotal = entry().copy(episodesWatched = 3)
        val (unchanged, raisedTo3) = applyCompletionProgress(unknownTotal, null)
        assertEquals(3, unchanged.episodesWatched)
        assertNull(raisedTo3)
    }

    @Test
    fun `normalizeProgress clamps garbage to zero or positive ints`() {
        assertEquals(0, normalizeProgress(null))
        assertEquals(0, normalizeProgress(-5))
        assertEquals(0, normalizeProgress(Double.NaN))
        assertEquals(0, normalizeProgress(Double.POSITIVE_INFINITY))
        assertEquals(7, normalizeProgress(7.9))
        assertEquals(1000, normalizeProgress(1000))
    }

    @Test
    fun `normalizeRating enforces 1 to 10`() {
        assertNull(normalizeRating(null))
        assertNull(normalizeRating(0))
        assertNull(normalizeRating(11))
        assertNull(normalizeRating(Double.NaN))
        assertEquals(1, normalizeRating(1))
        assertEquals(10, normalizeRating(10))
        assertEquals(8, normalizeRating(7.6))
    }

    @Test
    fun `normalizeTags lowercases trims dedupes and caps`() {
        assertEquals(listOf("one", "two"), normalizeTags(listOf("  One ", "TWO", "one", "")))
        assertEquals(emptyList<String>(), normalizeTags(null))
        val many = (1..40).map { "tag$it" }
        assertEquals(24, normalizeTags(many).size)
    }

    @Test
    fun `normalizeDateString keeps only real ISO calendar dates`() {
        assertEquals("2026-02-28", normalizeDateString("2026-02-28"))
        assertNull(normalizeDateString("2026-13-99"))
        assertNull(normalizeDateString("not a date"))
        assertNull(normalizeDateString(""))
        assertNull(normalizeDateString(null))
    }

    @Test
    fun `computeStats counts statuses episodes favorites and ratings`() {
        val items = listOf(
            item(TrackingStatus.WATCHING, episodes = 4, rating = 8, favorite = true, genres = listOf("Action")),
            item(TrackingStatus.WATCHING, episodes = 2, rating = 9, genres = listOf("Action", "Drama")),
            item(TrackingStatus.COMPLETED, episodes = 12, rating = null, completedOn = "2026-01-20"),
        )
        val stats = computeStats(items)
        assertEquals(3, stats.tracked)
        assertEquals(2, stats.byStatus[TrackingStatus.WATCHING])
        assertEquals(1, stats.byStatus[TrackingStatus.COMPLETED])
        assertEquals(18, stats.episodesWatched)
        assertEquals(1, stats.favorites)
        assertEquals(2, stats.ratingCount)
        assertEquals(8.5, stats.averageRating!!, 0.0001)
        assertEquals(2, stats.genreBreakdown.first { it.genre == "Action" }.count)
        assertEquals(1, stats.completionTrend.firstOrNull { it.key == "2026-01" }?.count)
    }

    private fun item(
        status: TrackingStatus,
        episodes: Int,
        rating: Int? = null,
        favorite: Boolean = false,
        genres: List<String> = emptyList(),
        completedOn: String? = null,
    ): LibraryItem = LibraryItem(
        meta = AnimeMeta(
            id = "jikan:${status.ordinal}-$episodes-${rating ?: 0}-$completedOn",
            source = "jikan",
            malId = null,
            title = "Show $episodes",
            genres = genres,
        ),
        entry = LibraryEntry(
            status = status,
            episodesWatched = episodes,
            userRating = rating,
            isFavorite = favorite,
            tags = emptyList(),
            notes = "",
            startedOn = null,
            completedOn = completedOn,
            rewatchCount = 0,
            createdAt = "2026-01-01T00:00:00Z",
            updatedAt = "2026-01-01T00:00:00Z",
        ),
    )
}
