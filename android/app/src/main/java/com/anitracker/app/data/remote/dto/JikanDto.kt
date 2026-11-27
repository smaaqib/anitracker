package com.anitracker.app.data.remote.dto

import com.google.gson.annotations.SerializedName

/* Jikan v4 response shapes. All fields optional — the provider is inconsistent. */

data class SearchResponse(
    @SerializedName("data") val data: List<AnimeDto>? = null,
)

data class DetailResponse(
    @SerializedName("data") val data: AnimeDto? = null,
)

data class RecommendationsResponse(
    @SerializedName("data") val data: List<RecommendationItemDto>? = null,
)

data class RecommendationItemDto(
    @SerializedName("entry") val entry: AnimeDto? = null,
)

data class AnimeDto(
    @SerializedName("mal_id") val malId: Long? = null,
    @SerializedName("url") val url: String? = null,
    @SerializedName("title") val title: String? = null,
    @SerializedName("title_english") val titleEnglish: String? = null,
    @SerializedName("title_japanese") val titleJapanese: String? = null,
    @SerializedName("title_synonyms") val titleSynonyms: List<String>? = null,
    @SerializedName("type") val type: String? = null,
    @SerializedName("episodes") val episodes: Int? = null,
    @SerializedName("status") val status: String? = null,
    @SerializedName("score") val score: Double? = null,
    @SerializedName("year") val year: Int? = null,
    @SerializedName("season") val season: String? = null,
    @SerializedName("synopsis") val synopsis: String? = null,
    @SerializedName("images") val images: ImagesDto? = null,
    @SerializedName("genres") val genres: List<NamedDto>? = null,
    @SerializedName("studios") val studios: List<NamedDto>? = null,
    @SerializedName("broadcast") val broadcast: BroadcastDto? = null,
    @SerializedName("aired") val aired: AiredDto? = null,
)

data class ImagesDto(
    @SerializedName("webp") val webp: ImageUrlsDto? = null,
    @SerializedName("jpg") val jpg: ImageUrlsDto? = null,
)

data class ImageUrlsDto(
    @SerializedName("large_image_url") val large: String? = null,
    @SerializedName("image_url") val normal: String? = null,
)

data class NamedDto(
    @SerializedName("name") val name: String? = null,
)

data class BroadcastDto(
    @SerializedName("day") val day: String? = null,
    @SerializedName("time") val time: String? = null,
    @SerializedName("timezone") val timezone: String? = null,
)

data class AiredDto(
    @SerializedName("prop") val prop: AiredPropDto? = null,
)

data class AiredPropDto(
    @SerializedName("from") val from: AiredFromDto? = null,
)

data class AiredFromDto(
    @SerializedName("year") val year: Int? = null,
)
