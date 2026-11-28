const http = require('http');
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

// Configure connection to your PostgreSQL instance
const pool = new Pool({
  host: process.env.PGHOST || '127.0.0.1',
  port: process.env.PGPORT || 5432,
  database: process.env.PGDATABASE || 'english_learning',
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'your_password',
  max: 5, // Keep pool small for 1GB RAM VPS
  idleTimeoutMillis: 30000
});

const INDEX_HTML = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));

const sendJSON = (res, status, data) => {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Cache-Control': 'public, max-age=60'
  });
  res.end(JSON.stringify(data));
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    // 1. Serve Client-Side Web App
    if (url.pathname === '/' || url.pathname === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(INDEX_HTML);
    }

    // 2. API: Fetch Lessons by Category
    if (url.pathname === '/api/lessons') {
      const type = url.searchParams.get('type') || 'vocabulary';
      let query = '';

      switch (type) {
        case 'vocabulary':
          query = `SELECT w.id, w.word, w.pos, v.meaning, v.example 
                   FROM english.vocabulary v JOIN english.words w ON w.id = v.word_id 
                   WHERE v.is_active = true ORDER BY RANDOM() LIMIT 20`;
          break;
        case 'synonyms_antonyms':
          query = `SELECT w.id, w.word, sa.synonym, sa.antonym 
                   FROM english.synonyms_antonyms sa JOIN english.words w ON w.id = sa.word_id 
                   WHERE sa.is_active = true ORDER BY RANDOM() LIMIT 20`;
          break;
        case 'verb_forms':
          query = `SELECT w.id, w.word AS v1, vf.v2, vf.v3, vf.v4, vf.v5, vf.verb_type 
                   FROM english.verb_forms vf JOIN english.words w ON w.id = vf.word_id 
                   WHERE vf.is_active = true ORDER BY RANDOM() LIMIT 20`;
          break;
        case 'basic_advance':
          query = `SELECT w.id, w.word AS basic, ba.advanced_word, ba.example 
                   FROM english.basic_advance ba JOIN english.words w ON w.id = ba.word_id 
                   WHERE ba.is_active = true ORDER BY RANDOM() LIMIT 20`;
          break;
        case 'speaking_practice':
          query = `SELECT id, topic, situation, say_this, also_say 
                   FROM english.speaking_practice 
                   WHERE is_active = true ORDER BY RANDOM() LIMIT 15`;
          break;
        case 'today_yesterday':
          query = `SELECT id, today_sentence, yesterday_sentence 
                   FROM english.today_yesterday 
                   WHERE is_active = true ORDER BY RANDOM() LIMIT 20`;
          break;
        default:
          return sendJSON(res, 400, { error: 'Invalid lesson type' });
      }

      const { rows } = await pool.query(query);
      return sendJSON(res, 200, { type, items: rows });
    }

    // 3. API: Fetch Dynamic Quiz Data (Generates distractors from your DB)
    if (url.pathname === '/api/quiz') {
      const { rows } = await pool.query(`
        SELECT w.id, w.word, v.meaning, v.example 
        FROM english.vocabulary v 
        JOIN english.words w ON w.id = v.word_id 
        WHERE v.is_active = true 
        ORDER BY RANDOM() LIMIT 40
      `);
      return sendJSON(res, 200, { pool: rows });
    }

    // 4. API: Fetch Word Game Pairs (Meaning Match & Verb Blitz)
    if (url.pathname === '/api/game') {
      const { rows } = await pool.query(`
        SELECT w.id, w.word, v.meaning 
        FROM english.vocabulary v 
        JOIN english.words w ON w.id = v.word_id 
        WHERE v.is_active = true AND length(v.meaning) < 65
        ORDER BY RANDOM() LIMIT 12
      `);
      return sendJSON(res, 200, { pairs: rows });
    }

    // 5. Health Check
    if (url.pathname === '/health') {
      return sendJSON(res, 200, { status: 'ok' });
    }

    res.writeHead(404);
    res.end('Not Found');
  } catch (err) {
    console.error('Server Error:', err.message);
    sendJSON(res, 500, { error: 'Database query failed' });
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`English Learning App running on port ${PORT}`);
});