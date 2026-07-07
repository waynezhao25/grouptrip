type MetadataValue = {
  value?: string
}

type WikimediaImageInfo = {
  thumburl?: string
  descriptionurl?: string
  extmetadata?: {
    Artist?: MetadataValue
    ImageDescription?: MetadataValue
    LicenseShortName?: MetadataValue
  }
}

type WikimediaPage = {
  index?: number
  title?: string
  extract?: string
  fullurl?: string
  imageinfo?: WikimediaImageInfo[]
}

type WikimediaResponse = {
  query?: {
    pages?: Record<string, WikimediaPage>
  }
}

export type WikimediaPlaceDetails = {
  imageUrl: string | null
  imageAttribution: string | null
  imageSourceUrl: string | null
  referenceText: string
}

function plainText(value = "") {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim()
}

function searchableWords(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .match(/[a-z0-9]+/g) ?? []
}

function relevanceScore(title: string, name: string, tripDestination: string) {
  const ignoredWords = new Set([
    ...searchableWords(tripDestination),
    "and",
    "at",
    "de",
    "do",
    "for",
    "in",
    "near",
    "of",
    "the",
  ])
  const destinationWords = searchableWords(name).filter(word => word.length > 2 && !ignoredWords.has(word))
  const titleWords = new Set(searchableWords(title))
  return destinationWords.filter(word => titleWords.has(word)).length
}

async function fetchJson(url: URL) {
  let response: Response

  try {
    response = await fetch(url, {
      headers: { "User-Agent": "GroupTrip/1.0 destination-details" },
      next: { revalidate: 60 * 60 * 24 * 7 },
    })
  } catch {
    return null
  }

  if (!response.ok) return null
  return (await response.json()) as WikimediaResponse
}

export async function findWikimediaPlaceDetails(name: string, tripDestination: string) {
  const query = `${name} ${tripDestination}`
  const imageUrl = new URL("https://commons.wikimedia.org/w/api.php")
  imageUrl.search = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: query,
    gsrnamespace: "6",
    gsrlimit: "5",
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "1200",
    format: "json",
    origin: "*",
  }).toString()

  const articleUrl = new URL("https://en.wikipedia.org/w/api.php")
  articleUrl.search = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: query,
    gsrnamespace: "0",
    gsrlimit: "1",
    prop: "extracts|info",
    exintro: "true",
    explaintext: "true",
    inprop: "url",
    format: "json",
    origin: "*",
  }).toString()

  const [imageData, articleData] = await Promise.all([fetchJson(imageUrl), fetchJson(articleUrl)])
  const imagePages = Object.values(imageData?.query?.pages ?? {}).sort(
    (first, second) => (first.index ?? 99) - (second.index ?? 99),
  )
  const matchingImagePage = imagePages.find(
    page => page.title && relevanceScore(page.title, name, tripDestination) > 0 && page.imageinfo?.[0]?.thumburl,
  )
  const imageInfo = matchingImagePage?.imageinfo?.[0]
  const metadata = imageInfo?.extmetadata
  const artist = plainText(metadata?.Artist?.value)
  const license = plainText(metadata?.LicenseShortName?.value)
  const attribution = [artist, license].filter(Boolean).join(" - ") || "Wikimedia Commons"

  const article = Object.values(articleData?.query?.pages ?? {}).find(
    page => page.title && relevanceScore(page.title, name, tripDestination) > 0,
  )
  const referenceParts = [
    article?.extract,
    plainText(metadata?.ImageDescription?.value),
    article?.fullurl ? `Reference: ${article.fullurl}` : "",
  ].filter(Boolean)

  return {
    imageUrl: imageInfo?.thumburl ?? null,
    imageAttribution: imageInfo ? attribution : null,
    imageSourceUrl: imageInfo?.descriptionurl ?? null,
    referenceText: referenceParts.join("\n\n"),
  } satisfies WikimediaPlaceDetails
}
