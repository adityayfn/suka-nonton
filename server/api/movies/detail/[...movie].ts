import * as cheerio from "cheerio"
import axios from "axios"
import { removeSeparator } from "~/utils/helper"
import type { epsLinksType, MovieDetailType, TvDetailType } from "~/types"

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)

  const checkRes = await fetch(config.checkUrl)
  if (!checkRes.ok) {
    throw createError({
      statusCode: 502,
      statusMessage: `Gagal mengambil mirror dari checkUrl (HTTP ${checkRes.status})`,
    })
  }

  const checkHtml = await checkRes.text()
  const $check = cheerio.load(checkHtml)
  const targetUrl = $check("center > a").attr("href")?.trim()

  if (!targetUrl) {
    throw createError({
      statusCode: 502,
      statusMessage: "Target URL mirror tidak ditemukan",
    })
  }

  const baseUrl = targetUrl.replace(/\/+$/, "")
  const rawMovieParam = event.context.params?.movie ?? ""
  const params = rawMovieParam.split("/").filter(Boolean)

  if (params.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: "Parameter movie wajib diisi",
    })
  }

  const url =
    params.length < 2
      ? `${baseUrl}/${params[0]}`
      : `${baseUrl}/${params[0]}/${params[1]}`

  const movieDetail: MovieDetailType[] = []
  const tvDetail: TvDetailType[] = []
  const dataMovie: Record<string, string> = {}

  try {
    console.log("[tv-eps] target url:", url)
    const res = await axios.get(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: `${baseUrl}/`,
      },
      timeout: 20000,
    })

    const $ = cheerio.load(res.data)

    const tabCount = $("ul.muvipro-player-tabs li").length
    const streamLinks: string[] = []
    for (let i = 1; i <= tabCount; i++) {
      streamLinks.push(`${url}/?player=${i}`)
    }

    const streamingLinks = await getStreamingLinks(streamLinks, url)
    const streamingLinksFiltered = streamingLinks.filter(Boolean)

    const eps_links_tv: epsLinksType[] = []
    $(".gmr-listseries a").each((i, el) => {
      if (i === 0) return
      const href = $(el).attr("href")?.trim()
      const tvId = href
        ? (() => {
            try {
              return new URL(href, baseUrl).pathname
            } catch {
              return href.replace(baseUrl, "")
            }
          })()
        : "tvId not found"

      eps_links_tv.push({
        title: $(el).text().trim(),
        tvId,
      })
    })

    const mainEl = $("#main").first()
    mainEl.find(".gmr-moviedata").each((_, ec) => {
      const [rawKey, rawVal] = removeSeparator($(ec).text())
      if (!rawKey || !rawVal) return
      const key = rawKey.trim().toLowerCase().replace(/\s+/g, "_")
      dataMovie[key] = rawVal.trim().toLowerCase()
    })

    if (params[0] !== "tv") {
      movieDetail.push({
        title: mainEl.find("h1.entry-title").text().trim(),
        description: mainEl.find("div.entry-content p").text().trim(),
        create_at: dataMovie.posted_on ?? "-",
        tagline: dataMovie.tagline ?? "-",
        rating: dataMovie.rate ?? "-",
        genre: dataMovie.genre ?? "-",
        duration: dataMovie.duration,
        release_date: dataMovie.year ?? "-",
        language: dataMovie.language ?? "-",
        director: dataMovie.by ?? "-",
        streamingLinks: streamingLinksFiltered,
      })
      return movieDetail
    }

    tvDetail.push({
      title: mainEl.find("h1.entry-title").text().trim(),
      trailer:
        mainEl.find(".gmr-embed-responsive iframe").attr("src") ??
        "trailer not found",
      description: mainEl.find("div.entry-content p").text().trim(),
      create_at: dataMovie.posted_on ?? "",
      director: dataMovie.by,
      genre: dataMovie.genre ?? "",
      release_date: dataMovie.release ?? dataMovie.year ?? "",
      number_of_eps: dataMovie.number_of_episode,
      eps_links: eps_links_tv,
    })
    return tvDetail
  } catch (error: any) {
    console.error("[movie detail error]", {
      url,
      code: error?.code,
      message: error?.message,
    })
    throw createError({
      statusCode: error?.response?.status ?? 502,
      statusMessage: error?.message ?? "Gagal mengambil detail dari upstream",
    })
  }
})

export async function getStreamingLinks(
  streamLinks: string[],
  referer: string,
): Promise<string[]> {
  const streamingLinks: string[] = []
  const seen = new Set<string>()

  for (const link of streamLinks) {
    if (seen.has(link)) continue
    seen.add(link)

    try {
      const res = await axios.get(link, {
        maxRedirects: 5,
        timeout: 15000,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
          Referer: referer,
        },
      })

      const $ = cheerio.load(res.data)
      const iframeSrc = $(".gmr-embed-responsive > iframe").attr("src")?.trim()
      if (iframeSrc) streamingLinks.push(iframeSrc)
    } catch (err: any) {
      console.error("[player fetch error]", {
        link,
        status: err?.response?.status,
        location: err?.response?.headers?.location,
        code: err?.code,
      })
    }
  }

  return streamingLinks
}
