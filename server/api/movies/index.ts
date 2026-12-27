import axios from "axios"
import * as cheerio from "cheerio"
import { MoviesType } from "~/types"
import { siteConfig } from "~/utils/siteConfig"

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()

  const res = await fetch(config.checkUrl)
  const html = await res.text()
  const $ = cheerio.load(html)

  const targetUrl = $("center > a").attr("href")

  const baseUrl = targetUrl!.replace(/\/+$/, "")

  const queryParams = getQuery(event)

  const page = Math.max(1, Number(queryParams.page) || 1)
  const category =
    typeof queryParams.genre === "string" ? queryParams.genre : ""
  const searchQuery = typeof queryParams.q === "string" ? queryParams.q : ""

  let scrapUrl = baseUrl

  if (category) {
    const params = new URLSearchParams({
      s: searchQuery,
      search: "advanced",
      post_type: "",
      index: "",
      orderby: "",
      genre: category,
      movieyear: "",
      country: "",
      quality: "",
    })
    scrapUrl =
      page > 1
        ? `${baseUrl}/page/${page}/?${params.toString()}`
        : `${baseUrl}/?${params.toString()}`
  } else if (page > 1 || searchQuery) {
    const params = new URLSearchParams({
      s: searchQuery,
      search: "advanced",
    })
    scrapUrl =
      page > 1
        ? `${baseUrl}/page/${page}/?${params.toString()}`
        : `${baseUrl}/?${params.toString()}`
  }

  const movies: MoviesType[] = []

  try {
    const res = await axios.get(scrapUrl, {
      maxRedirects: 8,
      timeout: 15000,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
        Referer: `${baseUrl}/`,
      },
    })

    const $ = cheerio.load(res.data)
    const movieEl = $("article.item-infinite")

    let lastPage = 0
    $(".pagination").each((_, element) => {
      $(element).find("a.next.page-numbers").remove()
      const text = $(element).find("a.page-numbers").last().text().trim()
      const parsed = Number(text)
      if (!Number.isNaN(parsed) && parsed > 0) lastPage = parsed
    })

    movieEl.each((_, element) => {
      const linkEl = $(element).find(".entry-title > a")
      const href = linkEl.attr("href") ?? ""

      movies.push({
        title: linkEl.text().trim(),
        movieId: href ? href.replace(baseUrl, "") : "movieId not found",
        thumbnail_url:
          $(element).find(".attachment-medium").attr("src") ??
          "thumbnail_url doesn't exist",
        rating: $(element).find(".gmr-rating-item").text().trim(),
        trailer:
          $(element)
            .find(".gmr-popup-button > a.gmr-trailer-popup")
            .attr("href") ?? "trailer not found",
      })
    })

    return { movies, page, lastPage }
  } catch (error: any) {
    const redirectLocation = error?.response?.headers?.location
    const finalUrl = error?.request?.res?.responseUrl

    console.error("[scraper error]", {
      scrapUrl,
      code: error?.code,
      status: error?.response?.status,
      redirectLocation,
      finalUrl,
      message: error?.message,
    })

    throw createError({
      statusCode: error?.response?.status || 500,
      statusMessage: error?.message || "Gagal mengambil data film",
      data: { scrapUrl, redirectLocation, finalUrl },
    })
  }
})
