import type { Source } from "./store.js";

/**
 * Curated starter feed list per sector. Each entry pins HQ lat/lon for globe v1.
 * Feeds that 404/403 at runtime are marked degraded via fetch_log and remain
 * editable through the chat agent later — this is a living config.
 */
export function seedSources(): Source[] {
  const S = (id: string, name: string, url: string, sector: string, hqLat: number, hqLon: number, scheduleMinutes = 30): Source => ({
    id, name, url, sector, hqLat, hqLon, scheduleMinutes, enabled: true,
  });

  const SF = 37.774929, SFL = -122.419416; // San Francisco
  const NY = 40.7128, NYL = -74.006;      // New York
  const LD = 51.5074, LDL = -0.1278;      // London
  const BER = 52.52, BERL = 13.405;       // Berlin
  const Riyadh = 24.7136, RiyadhL = 46.6753;    // Riyadh
  const MountainView = 37.3861, MountainViewL = -122.0839; // Mountain View

  return [
    // ---- AI ----
    S("ai-openai", "OpenAI Blog", "https://openai.com/news/rss.xml", "AI", SF, SFL),
    S("ai-deepmind", "DeepMind Blog", "https://deepmind.google/blog/rss.xml", "AI", 51.53, -0.13),
    S("ai-gradient", "The Gradient", "https://thegradient.pub/rss/", "AI", SF, SFL),
    S("ai-goog-ai", "Google AI Blog", "https://blog.google/technology/ai/rss/", "AI", SF, SFL),
    S("ai-baai", "BAIR Blog", "https://bair.berkeley.edu/blog/feed.xml", "AI", 37.87, -122.26),
    S("ai-hf", "Hugging Face Blog", "https://huggingface.co/blog/feed.xml", "AI", NY, NYL),
    S("ai-mitnews", "MIT News AI", "https://news.mit.edu/rss/topic/artificial-intelligence2", "AI", 42.36, -71.09),
    S("ai-stanfordhai", "Stanford HAI", "https://hai.stanford.edu/news/rss.xml", "AI", 37.4275, -122.1697),
    // ---- Physical AI ----
    S("pa-ieee", "IEEE Spectrum Robotics", "https://spectrum.ieee.org/feeds/topic/robotics.rss", "Physical AI", NY, NYL),
    S("pa-tc-robotics", "TechCrunch Robotics", "https://techcrunch.com/category/robotics/feed/", "Physical AI", SF, SFL),
    S("pa-bostondynamics", "Boston Dynamics", "https://bostondynamics.com/blog/feed/", "Physical AI", 42.3601, -71.09),
    S("pa-verity", "Verity", "https://verity.net/blog/index.xml", "Physical AI", 47.6062, -122.3321),
    S("pa-agility", "Agility Robotics", "https://agilityrobotics.com/blog.rss", "Physical AI", 44.052, -123.087),
    // ---- Technology startups ----
    S("ts-yc", "Y Combinator Blog", "https://www.ycombinator.com/blog/rss", "Technology startups", SF, SFL),
    S("ts-tc", "TechCrunch", "https://techcrunch.com/feed/", "Technology startups", SF, SFL),
    S("ts-nfx", "NFX", "https://www.nfx.com/blog/feed", "Technology startups", SF, SFL),
    S("ts-a16z", "a16z", "https://a16z.com/feed/", "Technology startups", SF, SFL),
    S("ts-tc-st", "TechCrunch Startups", "https://techcrunch.com/category/startups/feed/", "Technology startups", SF, SFL),
    S("ts-sift", "Tech.eu", "https://tech.eu/feed/", "Technology startups", 50.8503, 4.3517),
    S("ts-tnw", "TNW", "https://thenextweb.com/feed/", "Technology startups", BER, BERL),
    S("ts-vb", "VentureBeat", "https://venturebeat.com/feed/", "Technology startups", SF, SFL),
    // ---- Stocks ----
    S("st-cnbc", "CNBC Markets", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664", "Stocks", NY, NYL),
    S("st-marketwatch", "MarketWatch", "https://feeds.content.dowjones.io/public/rss/mw_topstories", "Stocks", NY, NYL),
    S("st-yahoo", "Yahoo Finance", "https://finance.yahoo.com/news/rssindex", "Stocks", NY, NYL),
    S("st-investing", "Investing.com News", "https://www.investing.com/rss/news.rss", "Stocks", 40.75, -73.99),
    S("st-barrons", "Barron's", "https://feeds.aol.com/barrons", "Stocks", NY, NYL),
    S("st-seekingalpha", "Seeking Alpha Market", "https://seekingalpha.com/market_currents.xml", "Stocks", 42.36, -71.05),
    // ---- Politics ----
    S("po-bbc", "BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml", "Politics", LD, LDL),
    S("po-reuters", "Reuters World", "https://feeds.reuters.com/reuters/worldNews", "Politics", LD, LDL),
    S("po-ap", "AP News", "https://apnews.com/rss/world", "Politics", NY, NYL),
    S("po-guardian", "The Guardian World", "https://www.theguardian.com/world/rss", "Politics", LD, LDL),
    S("po-aljazeera", "Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml", "Politics", Riyadh, RiyadhL),
    S("po-lemonde", "Le Monde", "https://www.lemonde.fr/en/rss/une.xml", "Politics", 48.8566, 2.3522),
    // ---- Finance ----
    S("fi-reuters-biz", "Reuters Business", "https://feeds.reuters.com/reuters/businessNews", "Finance", LD, LDL),
    S("fi-morningstar", "Morningstar", "https://feeds.finance.yahoo.com/rss/2.0/headline?s=%5EGSPC&region=US&lang=en-US", "Finance", 41.8781, -87.6298),
    S("fi-ft", "Financial Times", "https://www.ft.com/rss/home", "Finance", LD, LDL),
    S("fi-cnbc-fin", "CNBC Finance", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000341", "Finance", NY, NYL),
    S("fi-ecb", "ECB", "https://www.ecb.europa.eu/rss/press.html", "Finance", 50.1109, 8.6821),
    S("fi-thefly", "The Fly", "https://www.thefly.com/rss/", "Finance", NY, NYL),
    // ---- Relevant all-round news ----
    S("ar-gnews", "Google News (All)", "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en", "Relevant all-round news", MountainView, MountainViewL),
    S("ar-nyt", "New York Times", "https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml", "Relevant all-round news", NY, NYL),
    S("ar-wsj", "WSJ", "https://feeds.content.dowjones.io/public/rss/mw_topstories", "Relevant all-round news", NY, NYL),
    S("ar-bbc-top", "BBC Top Stories", "https://feeds.bbci.co.uk/news/rss.xml", "Relevant all-round news", LD, LDL),
    S("ar-cnni", "CNN International", "http://rss.cnn.com/rss/edition_world.rss", "Relevant all-round news", 33.749, -84.388),
    S("ar-npr", "NPR", "https://feeds.npr.org/1001/rss.xml", "Relevant all-round news", 38.9072, -77.0369),
    // ---- Science ----
    S("sc-nature", "Nature", "http://feeds.nature.com/nature/rss/current", "Science", LD, LDL),
    S("sc-sciencedaily", "ScienceDaily", "https://www.sciencedaily.com/rss/all.xml", "Science", 42.28, -71.8),
    S("sc-phys", "Phys.org", "https://phys.org/rss-feed/", "Science", 40.7715, -73.968),
    S("sc-sciam", "Scientific American", "https://www.scientificamerican.com/feed/", "Science", NY, NYL),
    S("sc-newatlas", "New Atlas", "https://newatlas.com/feed/", "Science", -33.8688, 151.2093),
    S("sc-nasanews", "NASA News", "https://www.nasa.gov/news-release/feed/", "Science", 29.563, -95.083),
  ];
}