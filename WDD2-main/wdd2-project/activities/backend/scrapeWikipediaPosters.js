import dotenv from 'dotenv';
import connectDB from './config/db.js';
import Product from './models/Product.js';
import fs from 'fs';
import path from 'path';
import https from 'https';

dotenv.config();

const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const fetchHtml = (url) => new Promise((resolve, reject) => {
  https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SchoolProjectBot/1.0)' } }, (res) => {
    let data = '';
    res.on('data', (chunk) => data += chunk);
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
        // follow redirect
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
    req.on('error', (err) => {
      fs.unlink(dest, () => {});
      reject(err);
    });
  } catch (err) {
    fs.unlink(dest, () => {});
    reject(err);
  }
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
    let updated = 0;

    for (const p of products) {
      const name = p.name;
      const slug = p.slug || name.toLowerCase().replace(/\s+/g, '-');
      console.log('\nProcessing:', name);

      const candidates = wikiCandidates(name);
      let posterUrl = null;
      for (const c of candidates) {
        const url = `https://en.wikipedia.org/wiki/${encodeURIComponent(c)}`;
        try {
          const html = await fetchHtml(url);
          const og = html.match(/<meta\s+property=\"og:image\"\s+content=\"([^\"]+)\"/i);
          if (og && og[1]) {
            posterUrl = og[1];
            console.log('Found poster via', url);
            break;
          }
        } catch (err) {
          // ignore and try next
        }
  await sleep(1200);
      }

      if (!posterUrl) {
        console.warn('No Wikipedia poster found for', name);
        continue;
      }

      try {
        const ext = path.extname(new URL(posterUrl).pathname) || '.jpg';
        const filename = `${slug}${ext}`;
        const dest = path.join(uploadsDir, filename);
        await download(posterUrl, dest);
        p.image = `/uploads/${filename}`;
        await p.save();
        updated++;
        const svg = path.join(uploadsDir, `${slug}.svg`);
        const png = path.join(uploadsDir, `${slug}.png`);
        try { if (fs.existsSync(svg)) fs.unlinkSync(svg); } catch(e){}
        try { if (fs.existsSync(png)) fs.unlinkSync(png); } catch(e){}
        console.log('Saved and updated product:', name);
      } catch (err) {
        console.warn('Failed to download poster for', name, err.message);
      }

  await sleep(2000);
    }

    console.log(`\nDone. Posters fetched/updated: ${updated}/${products.length}`);
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

run();
