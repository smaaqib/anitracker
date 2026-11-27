package com.anitracker.app

import android.app.Application
import androidx.room.Room
import com.anitracker.app.data.local.AppDatabase
import com.anitracker.app.data.local.LibraryRepository
import com.anitracker.app.data.local.PrefsRepository

/** Manual, dependency-injection-free wiring. One instance, app-scoped. */
class AnitrackerApp : Application() {
    lateinit var prefs: PrefsRepository
        private set
    lateinit var libraryRepository: LibraryRepository
        private set

    override fun onCreate() {
        super.onCreate()
        // No destructive fallback: the schema is v1 and stable. A future migration
        // must never silently wipe the user's library.
        val database = Room.databaseBuilder(this, AppDatabase::class.java, "anitracker.db").build()
        prefs = PrefsRepository(this)
        libraryRepository = LibraryRepository(database.libraryDao(), prefs)
    }
}
