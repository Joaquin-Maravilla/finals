import dotenv from 'dotenv';
import connectDB from './config/db.js';
import Product from './models/Product.js';
import fs from 'fs';
import path from 'path';
import https from 'https';

dotenv.config();

const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

// Mapping of product slug -> royalty-free image URL (Unsplash)
const posterMap = {
  'citizen-kane': 'https://images.unsplash.com/photo-1515378791036-0648a3ef77b2?auto=format&fit=crop&w=600&q=80',
  'casablanca': 'https://images.unsplash.com/photo-1502209524160-aca56a9c7d74?auto=format&fit=crop&w=600&q=80',
  'the-godfather': 'https://images.unsplash.com/photo-1508609349937-5ec4ae374ebf?auto=format&fit=crop&w=600&q=80',
  'pulp-fiction': 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=600&q=80',
  'inception': 'https://images.unsplash.com/photo-1505159942789-9e69a8d2a3d0?auto=format&fit=crop&w=600&q=80',
  'the-matrix': 'https://images.unsplash.com/photo-1505685296765-3a2736de412f?auto=format&fit=crop&w=600&q=80',
  'parasite': 'https://images.unsplash.com/photo-1482192596544-9eb780fc7f66?auto=format&fit=crop&w=600&q=80',
  'spirited-away': 'https://images.unsplash.com/photo-1475483768296-6163e08872a1?auto=format&fit=crop&w=600&q=80',
  'back-to-the-future': 'https://images.unsplash.com/photo-1526638196931-7b9e9a7f8f40?auto=format&fit=crop&w=600&q=80',
  'la-la-land': 'https://images.unsplash.com/photo-1508855784301-9f8d5d7f7b6b?auto=format&fit=crop&w=600&q=80',
  'moonlight': 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=600&q=80',
  'blade-runner-2049': 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=600&q=80',
};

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

async function run() {
  try {
    await connectDB();
    console.log('Connected to DB');

    const products = await Product.find();
    let downloaded = 0;
    for (const p of products) {
      const slug = p.slug || p.name.toLowerCase().replace(/\s+/g, '-');
      const url = posterMap[slug];
      if (!url) {
        console.log('No poster mapping for', slug);
        continue;
      }
      const ext = path.extname(url.split('?')[0]) || '.jpg';
      const filename = `${slug}${ext}`.replace(/\.[a-zA-Z0-9]{0,}\./, '.');
      const dest = path.join(uploadsDir, filename);

      try {
        console.log('Downloading', url, '->', filename);
        await download(url, dest);
        // update product.image to point to new file
        p.image = `/uploads/${filename}`;
        await p.save();
        downloaded++;
        // remove svg and png placeholders with same slug if present
        const svg = path.join(uploadsDir, `${slug}.svg`);
        const png = path.join(uploadsDir, `${slug}.png`);
        try { if (fs.existsSync(svg)) fs.unlinkSync(svg); } catch(e){/*ignore*/}
        try { if (fs.existsSync(png)) fs.unlinkSync(png); } catch(e){/*ignore*/}
        console.log('Updated product', p.name);
      } catch (err) {
        console.warn('Failed to download for', p.name, err.message);
      }
    }

    console.log(`Done. Posters downloaded/updated: ${downloaded}`);
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

run();
