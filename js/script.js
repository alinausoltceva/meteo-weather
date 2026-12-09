/* Open-Meteo API */

const WEATHER_API_URL = "https://api.open-meteo.com/v1/forecast";

/* Get weather forecast by coordinates */

async function getWeatherForecast(latitude, longitude) {
    if (
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
    ) {
        throw new Error("Некорректные координаты");
    }

    const params = new URLSearchParams({
        latitude: latitude,
        longitude: longitude,

        current: [
            "temperature_2m",
            "apparent_temperature",
            "wind_speed_10m",
            "weather_code"
        ].join(","),

        daily: [
            "weather_code",
            "temperature_2m_max",
            "temperature_2m_min"
        ].join(","),

        forecast_days: "3",
        timezone: "auto",
        wind_speed_unit: "ms"
    });

    const url = `${WEATHER_API_URL}?${params}`;

    try {
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`Ошибка API: ${response.status}`);
        }

        const data = await response.json();

        if (!data.current || !data.daily) {
            throw new Error("API вернул неполные данные");
        }

        return data;

    } catch (error) {
        console.error("Не удалось получить прогноз погоды:", error);
        throw error;
    }
}
