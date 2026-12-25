// ELH Zona - zapasove centrum
// Nacitani vysledku Tipsport extraligy

const ZONE = 'Europe/Prague';

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

function dateCz(offset = 0) {
  const d = new Date(Date.now() + offset * 86400000);
  return fmt.format(d);
}

function pick(o, ...keys) {
  for (const k of keys) {
    if (
      o &&
      o[k] !== undefined &&
      o[k] !== null
    ) {
      return o[k];
    }
  }

  return null;
}

function nameOf(x) {
  if (typeof x === 'string') {
    return x;
  }

  if (!x || typeof x !== 'object') {
    return null;
  }

  return pick(
    x,
    'short_name',
    'shortName',
    'name',
    'team_name',
    'teamName',
    'title'
  );
}

function normalizeGame(m) {
  if (!m || typeof m !== 'object') {
    return null;
  }

  const home = pick(
    m,
    'home',
    'homeTeam',
    'home_team',
    'domaci'
  );

  const away = pick(
    m,
    'away',
    'awayTeam',
    'away_team',
    'guest',
    'visitor',
    'hoste'
  );

  const hn = nameOf(home) || pick(
    m,
    'home_team_name',
    'home_team_short_name',
    'homeTeamName',
    'home_name'
  );

  const an = nameOf(away) || pick(
    m,
    'away_team_name',
    'away_team_short_name',
    'awayTeamName',
    'away_name'
  );

  if (
    typeof hn !== 'string' ||
    typeof an !== 'string'
  ) {
    return null;
  }

  const league = pick(
    m,
    'league_id',
    'leagueId',
    'competition_id'
  ) || pick(m.league, 'id');

  if (
    league !== null &&
    Number(league) !== 101
  ) {
    return null;
  }

  // Skore domacich
  const hs = pick(
    m,
    'score_home',
    'home_score',
    'homeScore'
  ) ?? pick(home, 'score', 'goals');

  // Skore hostu - opravene pole score_visitor
  const as = pick(
    m,
    'score_visitor',
    'away_score',
    'awayScore',
    'score_away',
    'score_guest'
  ) ?? pick(away, 'score', 'goals');

  const status = pick(
    m,
    'match_status',
    'status_name',
    'statusName'
  ) || pick(
    m.status,
    'name',
    'title'
  ) || pick(
    m,
    'status_code',
    'statusCode'
  ) || 'Stav neuveden';

  return {
    home: hn,
    away: an,

    homeScore:
      hs === null ? null : Number(hs),

    awayScore:
      as === null ? null : Number(as),

    status: String(status),

    time: pick(
      m,
      'start_time',
      'startTime',
      'time'
    ) || null
  };
}

function candidates(root) {
  const found = [];
  const seen = new Set();

  function visit(node, depth) {
    if (
      depth > 6 ||
      !node ||
      typeof node !== 'object' ||
      seen.has(node)
    ) {
      return;
    }

    seen.add(node);

    if (Array.isArray(node)) {
      for (const x of node) {
        visit(x, depth + 1);
      }

      return;
    }

    const g = normalizeGame(node);

    if (g) {
      found.push(g);
      return;
    }

    for (const [k, v] of Object.entries(node)) {
      if ([
        'odds',
        'bets',
        'markets',
        'betting',
        'players',
        'statistics'
      ].includes(k)) {
        continue;
      }

      if (typeof v === 'object') {
        visit(v, depth + 1);
      }
    }
  }

  visit(root, 0);

  return found;
}

exports.handler = async function(event) {
  const supplied =
    event.queryStringParameters?.date;

  const date = supplied || dateCz();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return {
      statusCode: 400,
      body: JSON.stringify({
        error: 'Datum musi byt YYYY-MM-DD'
      })
    };
  }

  const url =
    `https://json.esports.cz/hokejcz/scoreboard/${date}.json`;

  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(10000),

      headers: {
        accept: 'application/json'
      }
    });

    if (r.status === 404) {
      return {
        statusCode: 200,

        headers: {
          'content-type': 'application/json'
        },

        body: JSON.stringify({
          date,
          games: [],
          note: 'Pro tento den nejsou dostupna data.',
          source: url
        })
      };
    }

    if (!r.ok) {
      throw new Error(
        `Zdroj odpovedel HTTP ${r.status}`
      );
    }

    const raw = await r.json();

    const games = candidates(raw);

    if (!games.length) {
      return {
        statusCode: 422,

        headers: {
          'content-type': 'application/json'
        },

        body: JSON.stringify({
          error: 'Strukturu dat zatim neumime precist.',
          date,
          rootKeys: Object.keys(raw).slice(0, 15)
        })
      };
    }

    return {
      statusCode: 200,

      headers: {
        'content-type':
          'application/json; charset=utf-8',

        'cache-control':
          'public,max-age=30'
      },

      body: JSON.stringify({
        date,
        games,
        source: url,
        checkedAt: new Date().toISOString()
      })
    };

  } catch (e) {
    return {
      statusCode: 502,

      headers: {
        'content-type': 'application/json'
      },

      body: JSON.stringify({
        error: 'Nepodarilo se ziskat zapasy.',
        detail: String(e.message),
        date
      })
    };
  }
};
