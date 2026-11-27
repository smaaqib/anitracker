package com.anitracker.app.data.remote

import com.anitracker.app.data.remote.dto.DetailResponse
import com.anitracker.app.data.remote.dto.RecommendationsResponse
import com.anitracker.app.data.remote.dto.SearchResponse
import retrofit2.http.GET
import retrofit2.http.Path
import retrofit2.http.Query

interface JikanService {
    @GET("anime")
    suspend fun search(
        @Query("q") query: String,
        @Query("limit") limit: Int = 20,
        @Query("order_by") orderBy: String = "members",
        @Query("sort") sort: String = "desc",
    ): SearchResponse

    @GET("anime/{id}/full")
    suspend fun detail(@Path("id") id: Long): DetailResponse

    @GET("anime/{id}/recommendations")
    suspend fun recommendations(@Path("id") id: Long): RecommendationsResponse
}
