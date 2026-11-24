import "server-only";

import { z } from "zod";
import { readTextCapped, safeFetch } from "./safe-fetch";
import { configValue, defineClientTool, ToolInputError, type ToolImplementation } from "./types";

/** WMO weather interpretation codes used by Open-Meteo. */
const WEATHER_CODES: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Light freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Light freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snowfall",
  73: "Moderate snowfall",
  75: "Heavy snowfall",
  77: "Snow grains",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Slight snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  99: "Thunderstorm with heavy hail",
};

interface GeocodeResult {
  name: string;
  country?: string;
  country_code?: string;
  admin1?: string;
  admin2?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

interface GeocodeResponse {
  results?: GeocodeResult[];
}

/** Common country spellings that differ from Open-Meteo's names / ISO codes. */
const COUNTRY_ALIASES: Record<string, string> = { usa: "us", "u.s.": "us", "u.s.a.": "us", uk: "gb", "u.k.": "gb" };

/** Does a geocoding hit match a qualifier like "Maine", "France" or "US"? */
function matchesQualifier(place: GeocodeResult, qualifier: string): boolean {
  const q = COUNTRY_ALIASES[qualifier] ?? qualifier;
  if (place.country_code?.toLowerCase() === q) return true;
  return [place.admin1, place.admin2, place.country].some((field) => field?.toLowerCase().startsWith(q));
}

interface ForecastResponse {
  timezone: string;
  current_units: Record<string, string>;
  current: Record<string, number | string>;
  daily: Record<string, (number | string)[]>;
  daily_units: Record<string, string>;
}

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await safeFetch(url, { signal, timeoutMs: 10_000 });
  if (!response.ok) throw new Error(`Weather service responded with HTTP ${response.status}`);
  const { text, truncated } = await readTextCapped(response);
  if (truncated) throw new Error("The weather service sent an unexpectedly large response.");
  return JSON.parse(text) as T;
}

/** Weather via Open-Meteo: free, no API key required. https://open-meteo.com/ */
export const weatherTool: ToolImplementation = {
  id: "weather",
  resolve(node) {
    const imperial = configValue<string>(node.config, "units", "celsius") === "fahrenheit";
    const defaultDays = Math.min(14, Math.max(1, configValue(node.config, "forecastDays", 3)));

    return defineClientTool({
      name: node.name,
      description: node.description,
      inputSchema: z.object({
        location: z
          .string()
          .min(1)
          .max(120)
          .describe("City or place name, optionally with region and/or country, e.g. 'Dhaka', 'Paris, France' or 'Portland, Maine'"),
        days: z.number().int().min(1).max(14).optional().describe("Number of forecast days (1-14)"),
      }),
      async run({ location, days }, { signal }) {
        // Open-Meteo's geocoder only matches the place name, so search by name and use
        // the ", Region, Country" qualifiers to pick among the candidates.
        const [name, ...rest] = location.split(",").map((part) => part.trim());
        const qualifiers = rest.filter(Boolean).map((q) => q.toLowerCase());
        if (!name) throw new ToolInputError(`"${location}" doesn't start with a place name.`);
        const geo = await getJson<GeocodeResponse>(
          `https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=${encodeURIComponent(name)}`,
          signal,
        );
        const candidates = geo.results ?? [];
        const place = candidates.find((c) => qualifiers.every((q) => matchesQualifier(c, q)));

        if (!place) {
          const options = candidates.slice(0, 5).map((c) => [c.name, c.admin1, c.country].filter(Boolean).join(", "));
          throw new ToolInputError(
            options.length
              ? `Couldn't find "${location}". Places named "${name}" include ${options.join("; ")}. Add a region or country to narrow it down.`
              : `Couldn't find "${location}".`,
          );
        }

        const params = new URLSearchParams({
          latitude: String(place.latitude),
          longitude: String(place.longitude),
          timezone: "auto",
          forecast_days: String(days ?? defaultDays),
          current: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
          daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum",
          temperature_unit: imperial ? "fahrenheit" : "celsius",
          wind_speed_unit: imperial ? "mph" : "kmh",
          precipitation_unit: imperial ? "inch" : "mm",
        });
        const data = await getJson<ForecastResponse>(`https://api.open-meteo.com/v1/forecast?${params}`, signal);

        const tUnit = data.current_units.temperature_2m;
        const daily = (data.daily.time ?? []).map((date, i) => ({
          date,
          conditions: WEATHER_CODES[Number(data.daily.weather_code[i])] ?? "Unknown",
          high: `${data.daily.temperature_2m_max[i]}${tUnit}`,
          low: `${data.daily.temperature_2m_min[i]}${tUnit}`,
          precipitationChance: `${data.daily.precipitation_probability_max?.[i] ?? 0}%`,
          precipitation: `${data.daily.precipitation_sum?.[i] ?? 0} ${data.daily_units.precipitation_sum ?? ""}`.trim(),
        }));

        return {
          location: [place.name, place.admin1, place.country].filter(Boolean).join(", "),
          timezone: data.timezone,
          current: {
            time: data.current.time,
            conditions: WEATHER_CODES[Number(data.current.weather_code)] ?? "Unknown",
            temperature: `${data.current.temperature_2m}${tUnit}`,
            feelsLike: `${data.current.apparent_temperature}${tUnit}`,
            humidity: `${data.current.relative_humidity_2m}%`,
            wind: `${data.current.wind_speed_10m} ${data.current_units.wind_speed_10m}`,
            precipitation: `${data.current.precipitation} ${data.current_units.precipitation}`,
          },
          forecast: daily,
          source: "Open-Meteo",
        };
      },
    });
  },
};
