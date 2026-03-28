import dotenv from 'dotenv';
import connectDB from './config/db.js';
import Product from './models/Product.js';
import fs from 'fs';
import path from 'path';
import https from 'https';

dotenv.config();

const uploadsDir = path.join(process.cwd(), 'uploads');

const fetchHtml = (url) => new Promise((resolve, reject) => {
  https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SchoolProjectBot/1.0)' } }, (res) => {
    let data = '';
    res.on('data', (c) => data += c);
    res.on('end', () => resolve(data));
  }).on('error', reject);
});

const download = (url, dest, referer) => new Promise((resolve, reject) => {
  const file = fs.createWriteStream(dest);
  try {
    const opts = new URL(url);
    const headers = {
      'User-Agent': 'Mozilla/5.0 (compatible; SchoolProjectBot/1.0)',
      'Referer': referer || 'https://en.wikipedia.org/'
    };
    const req = https.get({ hostname: opts.hostname, path: opts.pathname + (opts.search || ''), headers }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return download(res.headers.location, dest, referer).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        reject(new Error('Request Failed. Status Code: ' + res.statusCode));
        res.resume();
        return;
      }
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
    });
    req.on('error', (err) => { fs.unlink(dest, () => {}); reject(err); });
  } catch (err) { fs.unlink(dest, () => {}); reject(err); }
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function wikiCandidates(name) {
  const base = name.replace(/\s+/g, '_');
  return [base, `${base}_(film)`, `${base}_(2016_film)`, `${base}_(2010_film)`, `${base}_(1972_film)`, `${base}_(1984_film)`];
}

async function run() {
  try {
    await connectDB();
    console.log('Connected to DB');

    const products = await Product.find();
    const missing = [];
    for (const p of products) {
      const img = p.image || '';
      const local = img.startsWith('/uploads/') ? path.join(uploadsDir, img.replace('/uploads/', '')) : null;
      if (!img || !local || !fs.existsSync(local)) missing.push(p);
    }

    if (!missing.length) {
      console.log('No missing poster files found.');
      process.exit(0);
    }

    console.log('Products missing images:', missing.map(m=>m.name).join(', '));

    const results = { fixed: [], failed: [] };
    for (const p of missing) {
      const name = p.name;
      const slug = p.slug || name.toLowerCase().replace(/\s+/g, '-');
      console.log('\nAttempting to fetch poster for', name);
      let found = false;
      try {
        const candidates = wikiCandidates(name);
        for (const c of candidates) {
          const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(c)}`;
          try {
            const html = await fetchHtml(url);
            const og = html.match(/<meta\s+property=\"og:image\"\s+content=\"([^\"]+)\"/i);
            if (og && og[1]) {
              const posterUrl = og[1];
              const ext = path.extname(new URL(posterUrl).pathname) || '.jpg';
              const filename = `${slug}${ext}`;
              const dest = path.join(uploadsDir, filename);
              try {
                await download(posterUrl, dest, url);
                p.image = `/uploads/${filename}`;
                await p.save();
                results.fixed.push(name);
                console.log('Downloaded and updated', name);
                found = true;
                break;
              } catch (err) {
                console.warn('Download failed for', name, err.message);
              }
            }
          } catch (err) {
            // ignore
          }
          await sleep(1500);
        }
      } catch (err) {
        console.error('Error while processing', name, err.message);
      }
      if (!found) {
        results.failed.push(name);
        console.warn('Could not fetch poster for', name);
      }
      await sleep(1200);
    }

    console.log('\nSummary: Fixed:', results.fixed.length, 'Failed:', results.failed.length);
    if (results.failed.length) console.log('Failed titles:', results.failed.join(', '));
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

run();
