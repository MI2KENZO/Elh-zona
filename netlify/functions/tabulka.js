exports.handler = async function () {
  try {
    const url =
      "https://sazkyweb.cz/data/extraliga-tabulka.json";

    const response = await fetch(url, {
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      throw new Error("HTTP " + response.status);
    }

    const data = await response.json();

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60"
      },
      body: JSON.stringify(data)
    };

  } catch (error) {
    return {
      statusCode: 502,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        error: "Nepodařilo se načíst tabulku",
        detail: error.message
      })
    };
  }
};
