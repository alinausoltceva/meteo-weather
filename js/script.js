/* Open-Meteo API */

const WEATHER_API_URL = "https://api.open-meteo.com/v1/forecast";
const GEOCODING_API_URL = "https://geocoding-api.open-meteo.com/v1/search";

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


/* Weather codes */

function getWeatherInfo(code) {
    switch (code) {
        case 0:
            return { description: "Ясно", icon: "☀️" };

        case 1:
            return { description: "Преимущественно ясно", icon: "🌤️" };

        case 2:
            return { description: "Переменная облачность", icon: "⛅" };

        case 3:
            return { description: "Пасмурно", icon: "☁️" };

        case 45:
        case 48:
            return { description: "Туман", icon: "🌫️" };

        case 51:
        case 53:
        case 55:
            return { description: "Морось", icon: "🌦️" };

        case 56:
        case 57:
            return { description: "Ледяная морось", icon: "🌧️" };

        case 61:
        case 63:
        case 65:
            return { description: "Дождь", icon: "🌧️" };

        case 66:
        case 67:
            return { description: "Ледяной дождь", icon: "🌧️" };

        case 71:
        case 73:
        case 75:
        case 77:
            return { description: "Снег", icon: "❄️" };

        case 80:
        case 81:
        case 82:
            return { description: "Ливень", icon: "🌧️" };

        case 85:
        case 86:
            return { description: "Снегопад", icon: "🌨️" };

        case 95:
        case 96:
        case 99:
            return { description: "Гроза", icon: "⛈️" };

        default:
            return { description: "Нет данных", icon: "—" };
    }
}


/* Date formatting */

function formatForecastDate(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);

    const date = new Date(year, month - 1, day);

    return date.toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "long"
    });
}


/* Weather data processing */

function processWeatherData(data) {
    if (
        !data ||
        !data.current ||
        !data.daily ||
        !Array.isArray(data.daily.time) ||
        !Array.isArray(data.daily.weather_code) ||
        !Array.isArray(data.daily.temperature_2m_max) ||
        !Array.isArray(data.daily.temperature_2m_min)
    ) {
        throw new Error("Некорректные данные о погоде");
    }

    const currentInfo = getWeatherInfo(data.current.weather_code);

    const current = {
        temperature: data.current.temperature_2m,
        feelsLike: data.current.apparent_temperature,
        windSpeed: data.current.wind_speed_10m,
        weatherCode: data.current.weather_code,
        description: currentInfo.description,
        icon: currentInfo.icon
    };

    const forecast = data.daily.time.map((date, index) => {
        const weatherInfo = getWeatherInfo(
            data.daily.weather_code[index]
        );

        const dayLabels = [
            "Сегодня",
            "Завтра",
            "Послезавтра"
        ];

        return {
            date: date,
            dateLabel: formatForecastDate(date),
            dayLabel: dayLabels[index] || formatForecastDate(date),
            temperatureMax: data.daily.temperature_2m_max[index],
            temperatureMin: data.daily.temperature_2m_min[index],
            weatherCode: data.daily.weather_code[index],
            description: weatherInfo.description,
            icon: weatherInfo.icon
        };
    });

    return {
        current: current,
        forecast: forecast
    };
}


/* Current location detection */

function getCurrentLocation() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("Ваш браузер не поддерживает геолокацию"));
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                resolve({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                });
            },

            (error) => {
                let message;

                switch (error.code) {
                    case error.PERMISSION_DENIED:
                        message = "Доступ к местоположению запрещён";
                        break;

                    case error.POSITION_UNAVAILABLE:
                        message = "Не удалось определить местоположение";
                        break;

                    case error.TIMEOUT:
                        message = "Время ожидания геолокации истекло";
                        break;

                    default:
                        message = "Произошла ошибка при определении местоположения";
                }

                reject(new Error(message));
            },

            {
                enableHighAccuracy: false,
                timeout: 10000,
                maximumAge: 300000
            }
        );
    });
}


/* Manual city selection */

/* Search for a city using Open-Meteo Geocoding API */

async function searchCity(cityName) {
    const params = new URLSearchParams({
        name: cityName,
        count: "1",
        language: "ru",
        format: "json"
    });

    const response = await fetch(`${GEOCODING_API_URL}?${params}`);

    if (!response.ok) {
        throw new Error("Не удалось выполнить поиск города");
    }

    const data = await response.json();

    if (!data.results || data.results.length === 0) {
        throw new Error("Город не найден. Проверьте название.");
    }

    const city = data.results[0];

    return {
        name: city.name,
        country: city.country || "",
        latitude: city.latitude,
        longitude: city.longitude
    };
}


/* Application initialization */

let currentLocation = null;
let currentWeather = null;

const cityDialog = document.getElementById("city-dialog");
const cityForm = document.getElementById("city-form");
const cityInput = document.getElementById("city-input");
const formError = document.getElementById("form-error");
const closeDialogButton = document.getElementById("close-dialog-button");
const cityNameElement = document.getElementById("city-name");


/* Open the city selection dialog */

function openCityDialog(message = "") {
    formError.textContent = message;
    cityInput.value = "";

    if (!cityDialog.open) {
        cityDialog.showModal();
    }

    cityInput.focus();
}


/* Load weather for the selected location */

async function loadWeatherForLocation(location) {
    try {
        currentLocation = location;

        const data = await getWeatherForecast(
            location.latitude,
            location.longitude
        );

        currentWeather = processWeatherData(data);

        console.log("Выбранное местоположение:", currentLocation);
        console.log("Обработанные погодные данные:", currentWeather);

        if (cityNameElement) {
            cityNameElement.textContent = location.name;
        }

    } catch (error) {
        console.error("Не удалось загрузить погоду:", error);

        if (cityDialog && !cityDialog.open) {
            openCityDialog("Не удалось загрузить погоду. Выберите город вручную.");
        } else {
            formError.textContent = "Не удалось загрузить погоду. Попробуйте ещё раз.";
        }
    }
}


/* Handle manual city selection */

cityForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const cityName = cityInput.value.trim();

    if (!cityName) {
        formError.textContent = "Введите название города";
        return;
    }

    formError.textContent = "";

    const submitButton = cityForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = "Поиск...";

    try {
        const city = await searchCity(cityName);

        const location = {
            name: city.country
                ? `${city.name}, ${city.country}`
                : city.name,
            latitude: city.latitude,
            longitude: city.longitude
        };

        cityDialog.close();

        await loadWeatherForLocation(location);

    } catch (error) {
        formError.textContent = error.message;

    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Выбрать город";
    }
});


/* Close the dialog */

closeDialogButton.addEventListener("click", () => {
    cityDialog.close();
});


/* Start the application */

async function initializeApp() {
    try {
        const coordinates = await getCurrentLocation();

        await loadWeatherForLocation({
            name: "Текущее местоположение",
            latitude: coordinates.latitude,
            longitude: coordinates.longitude
        });

    } catch (error) {
        console.warn(error.message);

        openCityDialog(
            "Не удалось определить местоположение. Введите название города."
        );
    }
}

initializeApp();
