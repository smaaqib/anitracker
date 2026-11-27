package com.anitracker.app.ui

import java.time.Duration
import java.time.Instant
import java.util.Locale

/** "3 days ago" style relative time, mirroring the web app's behaviour. */
fun timeAgoIso(iso: String?): String {
    if (iso.isNullOrBlank()) return ""
    val then = try {
        Instant.parse(iso)
    } catch (e: Exception) {
        return ""
    }
    val diff = Duration.between(then, Instant.now())
    val seconds = diff.seconds
    val abs = if (seconds < 0) -seconds else seconds
    val past = seconds >= 0
    val value: String = when {
        abs < 45 -> return "just now"
        abs < 3600 -> "${abs / 60} minute${plural(abs / 60)}"
        abs < 86_400 -> "${abs / 3600} hour${plural(abs / 3600)}"
        abs < 86_400L * 30 -> "${abs / 86_400} day${plural(abs / 86_400)}"
        abs < 86_400L * 365 -> "${abs / (86_400 * 30)} month${plural(abs / (86_400 * 30))}"
        else -> "${abs / (86_400 * 365)} year${plural(abs / (86_400 * 365))}"
    }
    return if (past) "$value ago" else "in $value"
}

private fun plural(n: Long): String = if (n == 1L) "" else "s"

fun formatIsoDate(iso: String?): String {
    if (iso.isNullOrBlank()) return ""
    return try {
        val instant = Instant.parse(iso)
        val date = instant.atZone(java.time.ZoneId.systemDefault()).toLocalDate()
        val month = date.month.getDisplayName(java.time.format.TextStyle.SHORT, Locale.US)
        "$month ${date.dayOfMonth}, ${date.year}"
    } catch (e: Exception) {
        ""
    }
}

/** Human label for a YYYY-MM-DD local date. */
fun formatLocalDate(dateStr: String?): String {
    if (dateStr.isNullOrBlank()) return ""
    return try {
        val date = java.time.LocalDate.parse(dateStr)
        val month = date.month.getDisplayName(java.time.format.TextStyle.SHORT, Locale.US)
        "$month ${date.dayOfMonth}, ${date.year}"
    } catch (e: Exception) {
        dateStr
    }
}
