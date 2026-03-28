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

const download = (url, dest) => new Promise((resolve, reject) => {
  const file = fs.createWriteStream(dest);
  https.get(url, (res) => {
    if (res.statusCode !== 200) {
      reject(new Error('Request Failed. Status Code: ' + res.statusCode));
      res.resume();
      return;
    }
    res.pipe(file);
    file.on('finish', () => file.close(resolve));
  }).on('error', (err) => {
    fs.unlink(dest, () => {});
    reject(err);
  });
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

      try {
        const searchUrl = `https://www.themoviedb.org/search?query=${encodeURIComponent(name)}`;
        const searchHtml = await fetchHtml(searchUrl);

        // find first /movie/<id>-<slug> link
        const movieLinkMatch = searchHtml.match(/href=\"(\/movie\/[^"]+)\"/i);
        if (!movieLinkMatch) {
          console.warn('No movie link found for', name);
          continue;
        }
        const moviePath = movieLinkMatch[1];
        const movieUrl = `https://www.themoviedb.org${moviePath}`;
        console.log('Found movie page:', movieUrl);

        const movieHtml = await fetchHtml(movieUrl);
        // look for og:image meta tag
        const ogMatch = movieHtml.match(/<meta\s+property=\"og:image\"\s+content=\"([^\"]+)\"/i);
        if (!ogMatch) {
          console.warn('No og:image found for', name);
          continue;
        }
        const posterUrl = ogMatch[1];
        console.log('Poster URL:', posterUrl);

        const ext = path.extname(new URL(posterUrl).pathname) || '.jpg';
        const filename = `${slug}${ext}`.replace(/\.[a-zA-Z0-9]{0,}\./, '.');
        const dest = path.join(uploadsDir, filename);

        try {
          await download(posterUrl, dest);
          p.image = `/uploads/${filename}`;
          await p.save();
          updated++;
          // remove old placeholders
          const svg = path.join(uploadsDir, `${slug}.svg`);
          const png = path.join(uploadsDir, `${slug}.png`);
          try { if (fs.existsSync(svg)) fs.unlinkSync(svg); } catch(e){}
          try { if (fs.existsSync(png)) fs.unlinkSync(png); } catch(e){}
          console.log('Saved and updated product:', name);
        } catch (err) {
          console.warn('Failed download for', name, err.message);
        }

        // be polite
        await sleep(1200);
      } catch (err) {
        console.error('Error processing', name, err.message);
      }
    }

    console.log(`\nDone. Posters fetched/updated: ${updated}/${products.length}`);
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

run();
