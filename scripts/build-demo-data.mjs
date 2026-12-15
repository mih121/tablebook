// Generates src/lib/demo-data.json (used by DEMO mode) and supabase/seed.sql from one definition.
import { writeFileSync } from 'node:fs';

let n = 0;
const uid = (p) => `${p}-0000-4000-8000-${String(++n).padStart(12, '0')}`;

const restaurants = [
  {
    key: 'lucia', name: 'Trattoria Lucia', cuisine: 'Italian', accent_color: '#C2410C',
    description: 'Wood-fired pizza, fresh pasta and a sunny terrace by the river.',
    address: 'Breg 12, Ljubljana', phone: '+386 1 234 5678', timezone: 'Europe/Ljubljana',
    open_time: '12:00', close_time: '23:00', closed_weekdays: [1],
    decor: [
      { type: 'kitchen', label: 'Kitchen', x: 760, y: 0, w: 240, h: 170 },
      { type: 'bar', label: 'Bar', x: 860, y: 200, w: 140, h: 330 },
      { type: 'window', label: 'Windows', x: 0, y: 0, w: 18, h: 700 },
      { type: 'entrance', label: 'Entrance', x: 420, y: 670, w: 160, h: 30 },
      { type: 'terrace', label: 'Terrace', x: 30, y: 470, w: 380, h: 200 },
    ],
    tables: [
      ['W1', 2, 'round', 'Window', 60, 40, 90, 90], ['W2', 2, 'round', 'Window', 60, 170, 90, 90],
      ['W3', 4, 'rect', 'Window', 50, 300, 120, 120],
      ['M1', 4, 'rect', 'Main room', 260, 60, 130, 110], ['M2', 4, 'rect', 'Main room', 460, 60, 130, 110],
      ['M3', 6, 'rect', 'Main room', 260, 250, 200, 110], ['M4', 2, 'round', 'Main room', 540, 260, 90, 90],
      ['B1', 2, 'round', 'Bar', 700, 250, 80, 80], ['B2', 2, 'round', 'Bar', 700, 400, 80, 80],
      ['T1', 4, 'round', 'Terrace', 70, 510, 120, 120], ['T2', 4, 'round', 'Terrace', 250, 510, 120, 120],
      ['L1', 8, 'rect', 'Main room', 470, 450, 260, 130],
    ],
    menu: [
      ['Antipasti', [
        ['Bruschetta al pomodoro', 'Grilled bread, tomato, garlic, basil', 7.5, ['vegetarian']],
        ['Burrata', 'Creamy burrata, cherry tomatoes, pesto', 12, ['vegetarian']],
        ['Vitello tonnato', 'Thin veal, tuna-caper sauce', 13.5, []],
      ]],
      ['Pizza', [
        ['Margherita', 'San Marzano tomato, fior di latte, basil', 10, ['vegetarian']],
        ['Diavola', 'Spicy salami, chilli oil, mozzarella', 13, ['spicy']],
        ['Tartufo', 'Truffle cream, mushrooms, mozzarella', 16, ['vegetarian']],
      ]],
      ['Pasta', [
        ['Tagliatelle al ragù', 'Slow-cooked beef & pork ragù', 14, []],
        ['Cacio e pepe', 'Tonnarelli, pecorino, black pepper', 12.5, ['vegetarian']],
        ['Linguine allo scoglio', 'Mussels, clams, prawns, cherry tomato', 19, []],
      ]],
      ['Dolci', [
        ['Tiramisù', 'Mascarpone, espresso, cocoa', 7, ['vegetarian']],
        ['Panna cotta', 'Vanilla, forest berries', 6.5, ['vegetarian', 'gluten-free']],
      ]],
    ],
  },
  {
    key: 'mira', name: 'Konoba Mira', cuisine: 'Balkan grill', accent_color: '#15803D',
    description: 'Charcoal grill, homemade bread and big tables for big groups.',
    address: 'Trubarjeva 40, Ljubljana', phone: '+386 1 765 4321', timezone: 'Europe/Ljubljana',
    open_time: '11:00', close_time: '23:30', closed_weekdays: [],
    decor: [
      { type: 'kitchen', label: 'Grill', x: 0, y: 0, w: 260, h: 150 },
      { type: 'bar', label: 'Bar', x: 300, y: 0, w: 300, h: 80 },
      { type: 'entrance', label: 'Entrance', x: 980, y: 280, w: 20, h: 160 },
      { type: 'stage', label: 'Live music', x: 760, y: 0, w: 240, h: 120 },
    ],
    tables: [
      ['1', 4, 'rect', 'Hall', 60, 220, 140, 110], ['2', 4, 'rect', 'Hall', 60, 380, 140, 110],
      ['3', 6, 'rect', 'Hall', 280, 180, 200, 120], ['4', 6, 'rect', 'Hall', 280, 360, 200, 120],
      ['5', 10, 'rect', 'Hall', 560, 200, 300, 130], ['6', 2, 'round', 'Corner', 600, 420, 90, 90],
      ['7', 2, 'round', 'Corner', 740, 420, 90, 90], ['8', 8, 'rect', 'Garden', 80, 560, 300, 110],
      ['9', 4, 'round', 'Garden', 470, 560, 120, 120], ['10', 4, 'round', 'Garden', 660, 560, 120, 120],
    ],
    menu: [
      ['Starters', [
        ['Ajvar & lepinja', 'Roasted pepper spread with homemade bread', 5.5, ['vegan']],
        ['Kajmak', 'Young cream cheese', 5, ['vegetarian']],
        ['Šopska salad', 'Tomato, cucumber, pepper, white cheese', 6.5, ['vegetarian', 'gluten-free']],
      ]],
      ['Grill', [
        ['Ćevapi (10 pcs)', 'With onion, kajmak and lepinja', 13, []],
        ['Pljeskavica', 'Stuffed with cheese and ham', 14.5, []],
        ['Mixed grill for two', 'Ćevapi, pljeskavica, sausages, chicken, pork neck', 34, []],
        ['Grilled vegetables', 'Seasonal vegetables, olive oil, garlic', 10, ['vegan', 'gluten-free']],
      ]],
      ['Desserts', [
        ['Baklava', 'Walnuts, honey syrup', 5, ['vegetarian']],
        ['Palačinke', 'Crêpes with walnut & chocolate', 6, ['vegetarian']],
      ]],
    ],
  },
  {
    key: 'sakura', name: 'Sakura Garden', cuisine: 'Japanese', accent_color: '#BE123C',
    description: 'Sushi counter, ramen and a quiet tatami room.',
    address: 'Slovenska 5, Ljubljana', phone: '+386 1 555 0100', timezone: 'Europe/Ljubljana',
    open_time: '17:00', close_time: '23:00', closed_weekdays: [0],
    decor: [
      { type: 'bar', label: 'Sushi counter', x: 220, y: 0, w: 560, h: 90 },
      { type: 'kitchen', label: 'Kitchen', x: 820, y: 0, w: 180, h: 200 },
      { type: 'garden', label: 'Zen garden', x: 0, y: 0, w: 180, h: 300 },
      { type: 'entrance', label: 'Entrance', x: 0, y: 600, w: 20, h: 100 },
    ],
    tables: [
      ['C1', 2, 'rect', 'Counter', 240, 120, 120, 70], ['C2', 2, 'rect', 'Counter', 400, 120, 120, 70],
      ['C3', 2, 'rect', 'Counter', 560, 120, 120, 70],
      ['A1', 4, 'rect', 'Dining', 240, 280, 140, 110], ['A2', 4, 'rect', 'Dining', 440, 280, 140, 110],
      ['A3', 2, 'round', 'Dining', 650, 290, 90, 90],
      ['Tatami', 8, 'rect', 'Tatami room', 600, 470, 340, 190],
      ['A4', 4, 'rect', 'Dining', 240, 470, 140, 110], ['A5', 4, 'rect', 'Dining', 420, 470, 140, 110],
    ],
    menu: [
      ['Sushi', [
        ['Salmon nigiri (2 pcs)', '', 6, ['gluten-free']],
        ['Dragon roll', 'Eel, avocado, cucumber, tare', 14, []],
        ['Veggie maki', 'Cucumber, avocado, pickled radish', 8, ['vegan']],
      ]],
      ['Ramen', [
        ['Tonkotsu', 'Pork broth, chashu, egg, nori', 15, []],
        ['Spicy miso', 'Miso broth, minced pork, chilli', 15, ['spicy']],
        ['Shiitake shoyu', 'Mushroom broth, tofu, greens', 14, ['vegan']],
      ]],
      ['Sweets', [
        ['Mochi trio', 'Matcha, black sesame, yuzu', 7, ['vegetarian', 'gluten-free']],
      ]],
    ],
  },
];

const out = { restaurants: [], tables: [], categories: [], items: [] };
for (const r of restaurants) {
  const id = uid('a1000000');
  out.restaurants.push({
    id, name: r.name, cuisine: r.cuisine, description: r.description, address: r.address, phone: r.phone,
    image_url: null, accent_color: r.accent_color, timezone: r.timezone, open_time: r.open_time,
    close_time: r.close_time, closed_weekdays: r.closed_weekdays, slot_minutes: 30, booking_minutes: 120,
    max_days_ahead: 30, floor_width: 1000, floor_height: 700, floor_decor: r.decor, is_active: true,
  });
  for (const [label, seats, shape, area, x, y, w, h] of r.tables)
    out.tables.push({ id: uid('b2000000'), restaurant_id: id, label, seats, min_party: 1, shape, area, x, y, w, h, is_active: true });
  r.menu.forEach(([cat, items], ci) => {
    const cid = uid('c3000000');
    out.categories.push({ id: cid, restaurant_id: id, name: cat, position: ci });
    items.forEach(([name, description, price, tags], ii) =>
      out.items.push({ id: uid('d4000000'), restaurant_id: id, category_id: cid, name, description, price, currency: 'EUR', tags, is_available: true, position: ii }));
  });
}
writeFileSync(new URL('../src/lib/demo-data.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');

const q = (v) => v === null || v === undefined ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const arr = (a) => `'{${a.map((x) => typeof x === 'number' ? x : `"${String(x).replace(/"/g, '\\"')}"`).join(',')}}'`;
let sql = `-- Demo data. Generated by scripts/build-demo-data.mjs — edit there, then: node scripts/build-demo-data.mjs\n`;
sql += `-- IMPORTANT: replace the notify_email below with the restaurant's real Gmail address.\n\n`;
for (const r of out.restaurants)
  sql += `insert into public.restaurants (id,name,cuisine,description,address,phone,accent_color,notify_email,timezone,open_time,close_time,closed_weekdays,slot_minutes,booking_minutes,max_days_ahead,floor_width,floor_height,floor_decor) values (${[r.id, r.name, r.cuisine, r.description, r.address, r.phone, r.accent_color, 'restaurant.owner@gmail.com', r.timezone, r.open_time, r.close_time].map(q).join(',')},${arr(r.closed_weekdays)},${r.slot_minutes},${r.booking_minutes},${r.max_days_ahead},${r.floor_width},${r.floor_height},${q(JSON.stringify(r.floor_decor))}::jsonb);\n`;
sql += '\n';
for (const t of out.tables)
  sql += `insert into public.restaurant_tables (id,restaurant_id,label,seats,shape,area,x,y,w,h) values (${[t.id, t.restaurant_id, t.label, t.seats, t.shape, t.area, t.x, t.y, t.w, t.h].map(q).join(',')});\n`;
sql += '\n';
for (const c of out.categories)
  sql += `insert into public.menu_categories (id,restaurant_id,name,position) values (${[c.id, c.restaurant_id, c.name, c.position].map(q).join(',')});\n`;
sql += '\n';
for (const i of out.items)
  sql += `insert into public.menu_items (id,restaurant_id,category_id,name,description,price,currency,tags,position) values (${[i.id, i.restaurant_id, i.category_id, i.name, i.description, i.price, i.currency].map(q).join(',')},${arr(i.tags)},${i.position});\n`;
writeFileSync(new URL('../supabase/seed.sql', import.meta.url), sql);
console.log(`ok: ${out.restaurants.length} restaurants, ${out.tables.length} tables, ${out.items.length} menu items`);
