import {
  CAMBODIA_PROVINCES,
  DEFAULT_EXCHANGE_RATE_KHR,
  DEFAULT_FREE_SHIPPING_THRESHOLD_KHR,
  DEFAULT_PRODUCT_IMAGE_URL,
  type FirestoreCollectionName,
} from '../../contracts/firebase-api.js';
import type { RawFirestoreDocument } from '../data/firestore-datasource.js';

export type SeedScenarioName = 'clean' | 'demo' | 'stress';

export type TriScenarioDataset = Record<FirestoreCollectionName, RawFirestoreDocument[]>;

const BASE_TIMESTAMP = '2026-11-27T04:00:00.000Z';

function buildProvinceFeesMap(): Record<string, number> {
  const fees: Record<string, number> = {};
  for (const province of CAMBODIA_PROVINCES) {
    fees[province] = 0;
  }
  return fees;
}

export function createCleanDataset(): TriScenarioDataset {
  return {
    categories: [],
    products: [],
    discounts: [],
    settings: [],
    reviews: [],
    orders: [],
    payments: [],
  };
}

export function createDemoDataset(nowMs: number = Date.now()): TriScenarioDataset {
  const nowIso = new Date(nowMs).toISOString();
  const future3Months = new Date(nowMs + 90 * 24 * 3600 * 1000).toISOString();
  const past1Day = new Date(nowMs - 24 * 3600 * 1000).toISOString();
  const future10Min = new Date(nowMs + 10 * 60 * 1000).toISOString();

  const settings: RawFirestoreDocument[] = [
    { key: 'store_name', group: 'general', value: 'RESET', updated_at: BASE_TIMESTAMP },
    { key: 'store_tagline', group: 'general', value: 'Start fresh.', updated_at: BASE_TIMESTAMP },
    {
      key: 'store_tagline_km',
      group: 'general',
      value: 'ចាប់ផ្តើមថ្មី។ ភាពសាមញ្ញនៃស្ទាយទំនើប។',
      updated_at: BASE_TIMESTAMP,
    },
    { key: 'exchange_rate', group: 'general', value: DEFAULT_EXCHANGE_RATE_KHR, updated_at: BASE_TIMESTAMP },
    {
      key: 'free_shipping_threshold',
      group: 'general',
      value: DEFAULT_FREE_SHIPPING_THRESHOLD_KHR,
      updated_at: BASE_TIMESTAMP,
    },
    {
      key: 'announcement_banner_en',
      group: 'general',
      value: 'Free delivery on orders over 200,000 ៛ | Instant QR checkout with Bakong KHQR',
      updated_at: BASE_TIMESTAMP,
    },
    {
      key: 'announcement_banner_km',
      group: 'general',
      value: 'ដឹកជញ្ជូនឥតគិតថ្លៃសម្រាប់ការបញ្ជាទិញចាប់ពី 200,000 ៛ ឡើងទៅ | ទូទាត់រហ័សជាមួយបាគង KHQR',
      updated_at: BASE_TIMESTAMP,
    },
    {
      key: 'province_shipping_fees',
      group: 'general',
      value: buildProvinceFeesMap(),
      updated_at: BASE_TIMESTAMP,
    },
    { key: 'store_email', group: 'general', value: 'support@reset.store', updated_at: BASE_TIMESTAMP },
    { key: 'store_phone', group: 'general', value: '+855 23 999 123', updated_at: BASE_TIMESTAMP },
    {
      key: 'store_address',
      group: 'general',
      value: 'Street 240, Daun Penh, Phnom Penh, Cambodia',
      updated_at: BASE_TIMESTAMP,
    },
    // Non-allowlisted probe setting to verify SETTINGS_PUBLIC_ALLOWLIST enforcement
    {
      key: 'internal_admin_webhook',
      group: 'secrets',
      value: 'should-never-appear-in-public-settings',
      updated_at: BASE_TIMESTAMP,
    },
  ];

  const categories: RawFirestoreDocument[] = [
    {
      id: 1,
      name: 'Tees & Tops',
      name_km: 'អាវយឺត និងអាវលើ',
      slug: 'tees-and-tops',
      description: 'Heavyweight combed organic cotton tees, crafted boxy silhouettes, and elevated basics.',
      description_km: 'អាវយឺតសាច់ក្រាស់ទន់កម្រិតខ្ពស់ ឌីហ្សាញទាន់សម័យ និងមានផាសុកភាពខ្ពស់។',
      image_url: DEFAULT_PRODUCT_IMAGE_URL,
      is_active: true,
      sort_order: 1,
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 2,
      name: 'Hoodies & Outerwear',
      name_km: 'អាវរងា និងអាវក្រៅ',
      slug: 'hoodies-and-outerwear',
      description: 'Architectural fleeces, 450 GSM loopback cotton hoodies, and technical windbreakers.',
      description_km: 'អាវរងាសាច់ក្រាស់ 450 GSM និងអាវក្រៅស្ទាយបែបទំនើប។',
      image_url: 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=1000&q=80',
      is_active: true,
      sort_order: 2,
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 3,
      name: 'Pants & Bottoms',
      name_km: 'ខោវែង និងខោខ្លី',
      slug: 'pants-and-bottoms',
      description: 'Tailored cargo pants, heavyweight sweatpants, relaxed pleat trousers, and modular shorts.',
      description_km: 'ខោការហ្គោ និងខោកីឡាសាច់ក្រាស់ ស័ក្តិសមសម្រាប់ជីវិតប្រចាំថ្ងៃ។',
      image_url: 'https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=1000&q=80',
      is_active: true,
      sort_order: 3,
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 4,
      name: 'Accessories & Headwear',
      name_km: 'គ្រឿងតុបតែង និងមួក',
      slug: 'accessories-and-headwear',
      description: 'Structured low-profile caps, heavy canvas tote bags, organic beanies, and leather goods.',
      description_km: 'មួកកាតឹប កាបូបក្រណាត់ស្វិតរឹងមាំ និងគ្រឿងតុបតែង។',
      image_url: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=1000&q=80',
      is_active: true,
      sort_order: 4,
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 5,
      name: 'Archived Capsule',
      name_km: 'កម្រងម៉ូដចាស់',
      slug: 'archived-capsule',
      description: 'Inactive category excluded from public endpoints.',
      description_km: null,
      image_url: null,
      is_active: false,
      sort_order: 99,
      updated_at: BASE_TIMESTAMP,
    },
  ];

  const products: RawFirestoreDocument[] = [
    {
      id: 1,
      category_id: 1,
      category_slug: 'tees-and-tops',
      name: 'RESET Raw Edge Heavyweight Tee',
      name_km: 'អាវយឺត RESET សាច់ក្រាស់គែមឆៅ',
      slug: 'reset-raw-edge-heavyweight-tee',
      sku_prefix: 'RST-TEE-01',
      tagline: '280 GSM combed cotton with subtle distressed hems.',
      tagline_km: 'សាច់កប្បាសសុទ្ធ 280 GSM ជាមួយការកាត់ថ្នេរគែមឆៅដ៏ទាក់ទាញ។',
      description: 'Engineered with 100% long-staple organic cotton at 280 GSM.',
      description_km: 'ផលិតឡើងពីសាច់កប្បាសធម្មជាតិសុទ្ធ 100% កម្រាស់ 280 GSM។',
      details: {
        fabric: '100% Organic Combed Cotton — 280 GSM',
        care: 'Cold machine wash inside out.',
        fit: 'Boxy drop-shoulder silhouette.',
        shipping: null,
      },
      base_price_cents: 115000,
      compare_at_price_cents: 135000,
      is_featured: true,
      is_new_arrival: true,
      is_best_seller: true,
      is_published: true,
      total_stock: 42,
      is_in_stock: true,
      average_rating: 4.8,
      review_count: 2,
      images: [
        { id: 1, image_url: DEFAULT_PRODUCT_IMAGE_URL, alt_text: 'Raw Edge Tee Front', is_primary: true, sort_order: 1 },
        { id: 2, image_url: 'https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?auto=format&fit=crop&w=1000&q=80', alt_text: 'Raw Edge Tee Back', is_primary: false, sort_order: 2 },
      ],
      variants: [
        { id: 101, sku: 'RST-TEE-01-BLK-S', size: 'S', color: 'Onyx Black', color_code: '#111111', price_cents: 115000, stock_quantity: 12, reserved_quantity: 0, available_stock: 12 },
        { id: 102, sku: 'RST-TEE-01-BLK-M', size: 'M', color: 'Onyx Black', color_code: '#111111', price_cents: 115000, stock_quantity: 18, reserved_quantity: 2, available_stock: 16 },
        { id: 103, sku: 'RST-TEE-01-BON-L', size: 'L', color: 'Raw Bone', color_code: '#EAE6DF', price_cents: 115000, stock_quantity: 14, reserved_quantity: 0, available_stock: 14 },
      ],
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 2,
      category_id: 1,
      category_slug: 'tees-and-tops',
      name: 'Boxy Minimalist Pocket Tee',
      name_km: 'អាវយឺតមានហោប៉ៅបែបតិចតួចនិយម',
      slug: 'boxy-minimalist-pocket-tee',
      sku_prefix: 'RST-TEE-02',
      tagline: 'Seamless chest pocket on relaxed architectural proportions.',
      tagline_km: 'ហោប៉ៅដើមទ្រូងបិទជិតយ៉ាងប្រណិត។',
      description: 'Designed for effortless everyday wear with flatlock stitching.',
      description_km: 'រចនាឡើងសម្រាប់ការស្លៀកពាក់ប្រចាំថ្ងៃយ៉ាងងាយស្រួល។',
      // Intentionally `[]` to match PHP FirebaseFirestoreService empty details serialization
      details: [],
      base_price_cents: 98000,
      compare_at_price_cents: null,
      is_featured: false,
      is_new_arrival: true,
      is_best_seller: false,
      is_published: true,
      total_stock: 20,
      is_in_stock: true,
      average_rating: 4.5,
      review_count: 1,
      images: [],
      variants: [
        { id: 104, sku: 'RST-TEE-02-GRY-M', size: 'M', color: 'Concrete Gray', color_code: '#8C8D8F', price_cents: 98000, stock_quantity: 10, reserved_quantity: 0, available_stock: 10 },
        { id: 105, sku: 'RST-TEE-02-BLK-XL', size: 'XL', color: 'Onyx Black', color_code: '#111111', price_cents: 98000, stock_quantity: 10, reserved_quantity: 0, available_stock: 10 },
      ],
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 3,
      category_id: 1,
      category_slug: 'tees-and-tops',
      name: 'RESET Monogram Oversized Tee',
      name_km: 'អាវយឺតអក្សរកាត់ RESET បែបទូលាយ',
      slug: 'reset-monogram-oversized-tee',
      sku_prefix: 'RST-TEE-03',
      tagline: 'High-density micro silicone chest emblem.',
      tagline_km: 'ឡូហ្គោអក្សរកាត់ស៊ីលីកូនតូចលើដើមទ្រូង។',
      description: 'Subtle branding with tonal rubberized emblem on the left chest.',
      description_km: 'ផលិតពីក្រណាត់កប្បាសទន់ត្រជាក់ ស័ក្តិសមជាមួយអាកាសធាតុកម្ពុជា។',
      details: [],
      base_price_cents: 125000,
      compare_at_price_cents: null,
      is_featured: true,
      is_new_arrival: false,
      is_best_seller: true,
      is_published: true,
      total_stock: 15,
      is_in_stock: true,
      average_rating: 5.0,
      review_count: 1,
      images: [
        { id: 3, image_url: 'https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?auto=format&fit=crop&w=1000&q=80', alt_text: 'Monogram Tee', is_primary: true, sort_order: 1 },
      ],
      variants: [
        { id: 106, sku: 'RST-TEE-03-BON-S', size: 'S', color: 'Raw Bone', color_code: '#EAE6DF', price_cents: 125000, stock_quantity: 8, reserved_quantity: 0, available_stock: 8 },
        { id: 107, sku: 'RST-TEE-03-CHR-L', size: 'L', color: 'Charcoal Heather', color_code: '#363738', price_cents: 125000, stock_quantity: 7, reserved_quantity: 0, available_stock: 7 },
      ],
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 4,
      category_id: 2,
      category_slug: 'hoodies-and-outerwear',
      name: 'Heavyweight 450 GSM Boxy Hoodie',
      name_km: 'អាវរងា Hoodie សាច់ក្រាស់ 450 GSM',
      slug: 'heavyweight-450-gsm-boxy-hoodie',
      sku_prefix: 'RST-HOD-01',
      tagline: 'Ultra-dense French terry with double-layer crossover hood.',
      tagline_km: 'សាច់ក្រណាត់ French terry កម្រាស់ 450 GSM ជាមួយមួកពីរជាន់។',
      description: 'Heavyweight 450 GSM French terry cotton free from drawstrings.',
      description_km: 'អាវរងាស្ទាយ streetwear ដ៏ពេញនិយមបំផុត។',
      details: { fabric: '450 GSM French Terry Cotton' },
      base_price_cents: 245000,
      compare_at_price_cents: 280000,
      is_featured: true,
      is_new_arrival: false,
      is_best_seller: true,
      is_published: true,
      total_stock: 19,
      is_in_stock: true,
      average_rating: 4.9,
      review_count: 1,
      images: [
        { id: 4, image_url: 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=1000&q=80', alt_text: 'Boxy Hoodie', is_primary: true, sort_order: 1 },
      ],
      variants: [
        { id: 108, sku: 'RST-HOD-01-BLK-M', size: 'M', color: 'Onyx Black', color_code: '#111111', price_cents: 245000, stock_quantity: 10, reserved_quantity: 1, available_stock: 9 },
        { id: 109, sku: 'RST-HOD-01-SLT-L', size: 'L', color: 'Charcoal Slate', color_code: '#2F353B', price_cents: 245000, stock_quantity: 10, reserved_quantity: 0, available_stock: 10 },
      ],
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 5,
      category_id: 2,
      category_slug: 'hoodies-and-outerwear',
      name: 'Minimalist Half-Zip Wind Pullover',
      name_km: 'អាវក្រៅខ្សែរូតពាក់កណ្តាលការពារខ្យល់',
      slug: 'minimalist-half-zip-wind-pullover',
      sku_prefix: 'RST-HOD-02',
      tagline: 'Water-repellent ripstop nylon with matte metallic zipper.',
      tagline_km: 'ក្រណាត់ Ripstop មិនជ្រាបទឹកស្រាលស្រួល។',
      description: 'Lightweight Japanese ripstop nylon with DWR finish.',
      description_km: 'ផលិតឡើងពីក្រណាត់នីឡុង Ripstop ជប៉ុនស្រាល មិនជ្រាបទឹក។',
      details: [],
      base_price_cents: 220000,
      compare_at_price_cents: null,
      is_featured: false,
      is_new_arrival: true,
      is_best_seller: false,
      is_published: true,
      total_stock: 8,
      is_in_stock: true,
      average_rating: 5.0,
      review_count: 0,
      images: [
        { id: 5, image_url: 'https://images.unsplash.com/photo-1544441893-675973e31985?auto=format&fit=crop&w=1000&q=80', alt_text: 'Wind Pullover', is_primary: true, sort_order: 1 },
      ],
      variants: [
        { id: 110, sku: 'RST-HOD-02-SND-M', size: 'M', color: 'Desert Sand', color_code: '#C4B59D', price_cents: 220000, stock_quantity: 8, reserved_quantity: 0, available_stock: 8 },
      ],
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 6,
      category_id: 2,
      category_slug: 'hoodies-and-outerwear',
      name: 'RESET Structured Canvas Work Jacket',
      name_km: 'អាវក្រៅក្រណាត់ Canvas ស្ទីល Workwear',
      slug: 'reset-structured-canvas-work-jacket',
      sku_prefix: 'RST-HOD-04',
      tagline: '14oz duck canvas with corduroy collar detailing.',
      tagline_km: 'ក្រណាត់ Canvas 14oz ស្វិតធន់។',
      description: 'Heavy-duty 14oz cotton duck canvas work jacket.',
      description_km: 'អាវក្រៅស្ទីលជាងដ៏រឹងមាំ។',
      details: [],
      base_price_cents: 320000,
      compare_at_price_cents: 360000,
      is_featured: true,
      is_new_arrival: true,
      is_best_seller: false,
      is_published: true,
      total_stock: 0,
      is_in_stock: false,
      average_rating: 5.0,
      review_count: 0,
      images: [
        { id: 6, image_url: 'https://images.unsplash.com/photo-1495105787522-5334e3ffa0ef?auto=format&fit=crop&w=1000&q=80', alt_text: 'Work Jacket', is_primary: true, sort_order: 1 },
      ],
      variants: [
        { id: 111, sku: 'RST-HOD-04-TAN-L', size: 'L', color: 'Tobacco Tan', color_code: '#8C5A2B', price_cents: 320000, stock_quantity: 2, reserved_quantity: 2, available_stock: 0 },
      ],
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 7,
      category_id: 3,
      category_slug: 'pants-and-bottoms',
      name: 'Wide-Leg Pleated Cotton Trousers',
      name_km: 'ខោជើងធំផ្នត់មុខសាច់កប្បាស',
      slug: 'wide-leg-pleated-cotton-trousers',
      sku_prefix: 'RST-PNT-01',
      tagline: 'Double front pleats with a relaxed straight fluid drape.',
      tagline_km: 'ផ្នត់មុខពីរជាន់ ជើងធំត្រង់ទូលាយ។',
      description: 'Cut from durable 300 GSM cotton twill with deep front double pleats.',
      description_km: 'ខោជើងធំដ៏ពេញនិយមក្នុងចំណោមយុវវ័យសម័យថ្មី។',
      details: [],
      base_price_cents: 195000,
      compare_at_price_cents: 225000,
      is_featured: true,
      is_new_arrival: true,
      is_best_seller: true,
      is_published: true,
      total_stock: 25,
      is_in_stock: true,
      average_rating: 4.7,
      review_count: 1,
      images: [
        { id: 7, image_url: 'https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?auto=format&fit=crop&w=1000&q=80', alt_text: 'Pleated Trousers', is_primary: true, sort_order: 1 },
      ],
      variants: [
        { id: 112, sku: 'RST-PNT-01-BLK-M', size: 'M', color: 'Onyx Black', color_code: '#111111', price_cents: 195000, stock_quantity: 15, reserved_quantity: 0, available_stock: 15 },
        { id: 113, sku: 'RST-PNT-01-NVY-L', size: 'L', color: 'Deep Navy', color_code: '#1C2331', price_cents: 195000, stock_quantity: 10, reserved_quantity: 0, available_stock: 10 },
      ],
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 8,
      category_id: 3,
      category_slug: 'pants-and-bottoms',
      name: 'RESET Modular Utility Cargo Pant',
      name_km: 'ខោការហ្គោ RESET មានហោប៉ៅច្រើន',
      slug: 'reset-modular-utility-cargo-pant',
      sku_prefix: 'RST-PNT-02',
      tagline: 'Bellowed 3D cargo pockets with concealed snap closures.',
      tagline_km: 'ហោប៉ៅ 3D ចំហៀងធំទូលាយ។',
      description: 'Tactical precision meets minimalist lines in stretch ripstop.',
      description_km: 'ខោការហ្គោស្ទាយ tactical បែបស្អាតសាមញ្ញ។',
      details: [],
      base_price_cents: 210000,
      compare_at_price_cents: null,
      is_featured: true,
      is_new_arrival: false,
      is_best_seller: true,
      is_published: true,
      total_stock: 14,
      is_in_stock: true,
      average_rating: 5.0,
      review_count: 0,
      images: [
        { id: 8, image_url: 'https://images.unsplash.com/photo-1517445312882-bc9910d016b7?auto=format&fit=crop&w=1000&q=80', alt_text: 'Tactical Cargo', is_primary: true, sort_order: 1 },
      ],
      variants: [
        { id: 114, sku: 'RST-PNT-02-OLV-M', size: 'M', color: 'Tactical Olive', color_code: '#404537', price_cents: 210000, stock_quantity: 7, reserved_quantity: 0, available_stock: 7 },
        { id: 115, sku: 'RST-PNT-02-CHR-XL', size: 'XL', color: 'Washed Charcoal', color_code: '#333333', price_cents: 210000, stock_quantity: 7, reserved_quantity: 0, available_stock: 7 },
      ],
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 9,
      category_id: 4,
      category_slug: 'accessories-and-headwear',
      name: 'RESET Heavy Canvas Daily Tote',
      name_km: 'កាបូបក្រណាត់ Canvas ប្រើប្រចាំថ្ងៃ',
      slug: 'reset-heavy-canvas-daily-tote',
      sku_prefix: 'RST-ACC-01',
      tagline: '18oz rigid canvas with interior laptop sleeve.',
      tagline_km: 'ក្រណាត់ Canvas 18oz រឹងមាំ មានថតដាក់កុំព្យូទ័រ។',
      description: 'Built for daily Phnom Penh commutes with reinforced webbing straps.',
      description_km: 'កាបូបក្រណាត់ស្វិតរឹងមាំសម្រាប់ការធ្វើដំណើរប្រចាំថ្ងៃ។',
      details: [],
      base_price_cents: 82000,
      compare_at_price_cents: null,
      is_featured: false,
      is_new_arrival: true,
      is_best_seller: true,
      is_published: true,
      total_stock: 30,
      is_in_stock: true,
      average_rating: 5.0,
      review_count: 0,
      images: [
        { id: 9, image_url: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=1000&q=80', alt_text: 'Canvas Tote', is_primary: true, sort_order: 1 },
      ],
      variants: [
        { id: 116, sku: 'RST-ACC-01-BON-OS', size: 'ONE SIZE', color: 'Raw Bone', color_code: '#EAE6DF', price_cents: 82000, stock_quantity: 30, reserved_quantity: 0, available_stock: 30 },
      ],
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 10,
      category_id: 4,
      category_slug: 'accessories-and-headwear',
      name: 'Low-Profile Brushed Twill Cap',
      name_km: 'មួកកាតឹបក្រណាត់ Twill សាច់ទន់',
      slug: 'low-profile-brushed-twill-cap',
      sku_prefix: 'RST-ACC-02',
      tagline: '6-panel unstructured crown with matte buckle strap.',
      tagline_km: 'មួក ៦ ផ្ទាំងទម្រង់ទាប ជាមួយគន្លឹះលោហធាតុម៉ាត់។',
      description: 'Clean everyday headwear with tonal embroidered wordmark.',
      description_km: 'មួកពាក់ប្រចាំថ្ងៃជាមួយអក្សរប៉ាក់ RESET។',
      details: [],
      base_price_cents: 65000,
      compare_at_price_cents: 75000,
      is_featured: false,
      is_new_arrival: false,
      is_best_seller: false,
      is_published: true,
      total_stock: 22,
      is_in_stock: true,
      average_rating: 5.0,
      review_count: 0,
      images: [
        { id: 10, image_url: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=1000&q=80', alt_text: 'Twill Cap', is_primary: true, sort_order: 1 },
      ],
      variants: [
        { id: 117, sku: 'RST-ACC-02-BLK-OS', size: 'ONE SIZE', color: 'Onyx Black', color_code: '#111111', price_cents: 65000, stock_quantity: 22, reserved_quantity: 0, available_stock: 22 },
      ],
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 99,
      category_id: 1,
      category_slug: 'tees-and-tops',
      name: 'Unpublished Secret Prototype Tee',
      name_km: null,
      slug: 'unpublished-secret-prototype-tee',
      sku_prefix: 'RST-DRAFT-99',
      tagline: 'Draft only',
      tagline_km: null,
      description: 'Should never appear on public storefront endpoints.',
      description_km: null,
      details: [],
      base_price_cents: 100000,
      compare_at_price_cents: null,
      is_featured: true,
      is_new_arrival: true,
      is_best_seller: true,
      is_published: false,
      total_stock: 10,
      is_in_stock: true,
      average_rating: 5.0,
      review_count: 0,
      images: [],
      variants: [],
      updated_at: BASE_TIMESTAMP,
    },
  ];

  const reviews: RawFirestoreDocument[] = [
    {
      id: 1,
      product_id: 1,
      author_name: 'Dara Sok',
      rating: 5,
      title: 'Incredible 280 GSM weight',
      body: 'Holds its boxy shape even after multiple washes in Phnom Penh.',
      is_verified_purchase: true,
      is_approved: true,
      email: 'leak-probe@example.com',
      created_at: '2026-11-20T08:00:00.000Z',
      updated_at: '2026-11-20T08:00:00.000Z',
    },
    {
      id: 2,
      product_id: 1,
      author_name: 'Vanna Keo',
      rating: 4,
      title: 'Clean raw edge',
      body: 'Drop shoulder fit looks crisp with pleated trousers.',
      is_verified_purchase: true,
      is_approved: true,
      created_at: '2026-11-22T09:30:00.000Z',
      updated_at: '2026-11-22T09:30:00.000Z',
    },
    {
      id: 3,
      product_id: 2,
      author_name: 'Sophea Lim',
      rating: 5,
      title: 'Great pocket tee',
      body: 'Minimal and comfortable all day.',
      is_verified_purchase: false,
      is_approved: true,
      created_at: '2026-11-23T10:15:00.000Z',
      updated_at: '2026-11-23T10:15:00.000Z',
    },
    {
      id: 4,
      product_id: 3,
      author_name: 'Rithy Meas',
      rating: 5,
      title: 'Crisp monogram',
      body: 'Silicone emblem feels solid and clean.',
      is_verified_purchase: true,
      is_approved: true,
      created_at: '2026-11-24T11:00:00.000Z',
      updated_at: '2026-11-24T11:00:00.000Z',
    },
    {
      id: 5,
      product_id: 4,
      author_name: 'Bopha Chan',
      rating: 5,
      title: '450 GSM is heavy',
      body: 'Best hoodie silhouette in town.',
      is_verified_purchase: true,
      is_approved: true,
      created_at: '2026-11-25T14:20:00.000Z',
      updated_at: '2026-11-25T14:20:00.000Z',
    },
    {
      id: 6,
      product_id: 7,
      author_name: 'Kosal Nhem',
      rating: 5,
      title: 'Fluid drape',
      body: 'Double front pleats drape nicely.',
      is_verified_purchase: true,
      is_approved: true,
      created_at: '2026-11-26T16:45:00.000Z',
      updated_at: '2026-11-26T16:45:00.000Z',
    },
    {
      id: 99,
      product_id: 1,
      author_name: 'Pending Moderator',
      rating: 1,
      title: 'Hidden unapproved review',
      body: 'Must never leak to storefront.',
      is_verified_purchase: false,
      is_approved: false,
      created_at: '2026-11-27T01:00:00.000Z',
      updated_at: '2026-11-27T01:00:00.000Z',
    },
  ];

  const discounts: RawFirestoreDocument[] = [
    {
      id: 1,
      code: 'RESET10',
      type: 'percentage',
      value: 10,
      min_spend_cents: 100000,
      max_uses: 500,
      used_count: 14,
      starts_at: past1Day,
      expires_at: future3Months,
      is_active: true,
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 2,
      code: 'FREESHIP',
      type: 'free_shipping',
      value: 0,
      min_spend_cents: 0,
      max_uses: 300,
      used_count: 45,
      starts_at: past1Day,
      expires_at: future3Months,
      is_active: true,
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 3,
      code: 'STARTFRESH',
      type: 'fixed_amount',
      value: 60000,
      min_spend_cents: 250000,
      max_uses: 200,
      used_count: 8,
      starts_at: past1Day,
      expires_at: future3Months,
      is_active: true,
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 4,
      code: 'EXPIRED50',
      type: 'percentage',
      value: 50,
      min_spend_cents: 0,
      max_uses: 100,
      used_count: 100,
      starts_at: past1Day,
      expires_at: past1Day,
      is_active: false,
      updated_at: BASE_TIMESTAMP,
    },
  ];

  const orders: RawFirestoreDocument[] = [
    {
      id: 1,
      number: 'RST-20261127-0001',
      status: 'paid',
      currency: 'KHR',
      exchange_rate: 4100,
      subtotal_cents: 245000,
      discount_cents: 24500,
      discount_code: 'RESET10',
      shipping_fee_cents: 12000,
      shipping_method: 'express',
      total_cents: 232500,
      total_charged_currency_amount: 232500,
      province: 'Phnom Penh',
      items_count: 1,
      shipping_carrier: 'RESET Express Courier',
      tracking_number: 'RST-EXP-9001',
      paid_at: nowIso,
      shipped_at: null,
      delivered_at: null,
      cancelled_at: null,
      // Probe PII keys to verify FORBIDDEN_SENSITIVE_KEYS scrubber
      email: 'should-be-stripped@example.com',
      phone: '+855 12 000 000',
      street_address: 'Secret Street 123',
      updated_at: nowIso,
    },
    {
      id: 2,
      number: 'RST-20261127-0002',
      status: 'pending_payment',
      currency: 'USD',
      exchange_rate: 4100,
      subtotal_cents: 195000,
      discount_cents: 0,
      discount_code: null,
      shipping_fee_cents: 0,
      shipping_method: 'standard',
      total_cents: 195000,
      total_charged_currency_amount: 47.56,
      province: 'Siem Reap',
      items_count: 1,
      shipping_carrier: null,
      tracking_number: null,
      paid_at: null,
      shipped_at: null,
      delivered_at: null,
      cancelled_at: null,
      updated_at: nowIso,
    },
    {
      id: 3,
      number: 'RST-20261127-0003',
      status: 'shipped',
      currency: 'KHR',
      exchange_rate: 4100,
      subtotal_cents: 325000,
      discount_cents: 60000,
      discount_code: 'STARTFRESH',
      shipping_fee_cents: 0,
      shipping_method: 'standard',
      total_cents: 265000,
      total_charged_currency_amount: 265000,
      province: 'Battambang',
      items_count: 2,
      shipping_carrier: 'Virak Buntham',
      tracking_number: 'VET-BB-44112',
      paid_at: past1Day,
      shipped_at: nowIso,
      delivered_at: null,
      cancelled_at: null,
      updated_at: nowIso,
    },
  ];

  const payments: RawFirestoreDocument[] = [
    {
      id: 1,
      order_id: 1,
      order_number: 'RST-20261127-0001',
      provider: 'bakong_khqr',
      currency: 'KHR',
      amount: 232500,
      status: 'paid',
      expires_at: future10Min,
      paid_at: nowIso,
      // Probe secret keys to verify FORBIDDEN_SENSITIVE_KEYS scrubber
      qr_string: '000201010212SECRET_QR',
      md5: 'deadbeef00112233',
      account_id: 'reset@wing',
      bakong_response: { responseCode: 0 },
      updated_at: nowIso,
    },
    {
      id: 2,
      order_id: 2,
      order_number: 'RST-20261127-0002',
      provider: 'bakong_khqr',
      currency: 'USD',
      amount: 47.56,
      status: 'pending',
      expires_at: future10Min,
      paid_at: null,
      updated_at: nowIso,
    },
    {
      id: 3,
      order_id: 3,
      order_number: 'RST-20261127-0003',
      provider: 'bakong_khqr',
      currency: 'KHR',
      amount: 265000,
      status: 'paid',
      expires_at: past1Day,
      paid_at: past1Day,
      updated_at: past1Day,
    },
  ];

  return {
    categories,
    products,
    discounts,
    settings,
    reviews,
    orders,
    payments,
  };
}

export function createStressDataset(productCount = 520): TriScenarioDataset {
  const demo = createDemoDataset();
  const categories = [...demo.categories];

  // Expand to 8 active categories
  const extraCategories: RawFirestoreDocument[] = [
    {
      id: 6,
      name: 'Denim & Workwear',
      name_km: 'ខោខូវប៊យ និងឈុតជាង',
      slug: 'denim-and-workwear',
      description: 'Selvedge denim and reinforced canvas silhouettes.',
      description_km: 'ខោខូវប៊យសាច់ក្រាស់ និងឈុតជាងរឹងមាំ។',
      image_url: DEFAULT_PRODUCT_IMAGE_URL,
      is_active: true,
      sort_order: 5,
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 7,
      name: 'Technical Layering',
      name_km: 'អាវស្រទាប់បច្ចេកទេស',
      slug: 'technical-layering',
      description: 'Breathable shells for monsoon season.',
      description_km: 'អាវការពារទឹកភ្លៀង និងខ្យល់។',
      image_url: DEFAULT_PRODUCT_IMAGE_URL,
      is_active: true,
      sort_order: 6,
      updated_at: BASE_TIMESTAMP,
    },
    {
      id: 8,
      name: 'Limited Editions 🔥',
      name_km: 'កម្រងមានកំណត់ 🔥',
      slug: 'limited-editions',
      description: 'Numbered studio drops.',
      description_km: 'ផលិតក្នុងចំនួនមានកំណត់។',
      image_url: DEFAULT_PRODUCT_IMAGE_URL,
      is_active: true,
      sort_order: 7,
      updated_at: BASE_TIMESTAMP,
    },
  ];
  categories.push(...extraCategories);

  const activeCategorySlugs = [
    { id: 1, slug: 'tees-and-tops' },
    { id: 2, slug: 'hoodies-and-outerwear' },
    { id: 3, slug: 'pants-and-bottoms' },
    { id: 4, slug: 'accessories-and-headwear' },
    { id: 6, slug: 'denim-and-workwear' },
    { id: 7, slug: 'technical-layering' },
    { id: 8, slug: 'limited-editions' },
  ];

  const palette = [
    { name: 'Onyx Black', code: '#111111' },
    { name: 'Raw Bone', code: '#EAE6DF' },
    { name: 'Tactical Olive', code: '#404537' },
    { name: 'Concrete Gray', code: '#8C8D8F' },
  ] as const;

  const sizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;
  const products: RawFirestoreDocument[] = [];
  const reviews: RawFirestoreDocument[] = [];

  // Adversarial edge-case records at positions 0..3
  const unbroken220 = `RESET-STRESS-${'X'.repeat(210)}`;
  const xssProbe = `<script>alert('xss')</script> O'Reilly & "Quotes" <img src=x onerror=alert(1)>`;
  const khmerEmoji = 'អាវយឺត RESET សាច់ក្រាស់កម្រិតខ្ពស់ ២៨០ ក្រាម 🔥🖤🇰🇭';

  for (let i = 1; i <= productCount; i += 1) {
    const cat = activeCategorySlugs[i % activeCategorySlugs.length]!;
    const c1 = palette[i % palette.length]!;
    const c2 = palette[(i + 1) % palette.length]!;
    const s1 = sizes[i % sizes.length]!;
    const s2 = sizes[(i + 2) % sizes.length]!;

    const basePrice =
      i === 1 ? 0 : i === 2 ? 1 : i === 3 ? 999999999 : 45000 + ((i * 3500) % 350000);
    const compareAt = i % 3 === 0 ? basePrice + 25000 : null;
    const stock1 = i % 10 === 0 ? 0 : (i % 25) + 1;
    const stock2 = i % 10 === 0 ? 0 : ((i + 3) % 15) + 1;
    const totalStock = stock1 + stock2;

    const name =
      i === 1
        ? unbroken220
        : i === 2
          ? xssProbe
          : i === 3
            ? khmerEmoji
            : `RESET Archive Garment #${String(i).padStart(4, '0')}`;

    products.push({
      id: i,
      category_id: cat.id,
      category_slug: cat.slug,
      name,
      name_km: i === 2 ? xssProbe : `${khmerEmoji} #${i}`,
      slug: `reset-stress-garment-${i}`,
      sku_prefix: `RST-STR-${String(i).padStart(4, '0')}`,
      tagline: i === 1 ? unbroken220 : `Stress fixture tagline for item ${i}`,
      tagline_km: i === 3 ? khmerEmoji : `ព័ត៌មានសង្ខេប ${i}`,
      description:
        i === 2
          ? `XSS probe payload ${xssProbe}`
          : `Architectural RESET garment #${i} crafted in Phnom Penh.`,
      description_km: `${khmerEmoji} — លេខកូដ ${i}`,
      details: i % 2 === 0 ? [] : { fabric: '280 GSM Cotton', fit: 'Boxy' },
      base_price_cents: basePrice,
      compare_at_price_cents: compareAt,
      is_featured: i % 5 === 0,
      is_new_arrival: i % 4 === 0,
      is_best_seller: i % 6 === 0,
      is_published: true,
      total_stock: totalStock,
      is_in_stock: totalStock > 0,
      average_rating: 4.5,
      review_count: 1,
      images: [
        {
          id: i,
          image_url: DEFAULT_PRODUCT_IMAGE_URL,
          alt_text: `Stress Product ${i}`,
          is_primary: true,
          sort_order: 1,
        },
      ],
      variants: [
        {
          id: i * 10 + 1,
          sku: `RST-STR-${i}-${s1}`,
          size: s1,
          color: c1.name,
          color_code: c1.code,
          price_cents: basePrice,
          stock_quantity: stock1,
          reserved_quantity: 0,
          available_stock: stock1,
        },
        {
          id: i * 10 + 2,
          sku: `RST-STR-${i}-${s2}`,
          size: s2,
          color: c2.name,
          color_code: c2.code,
          price_cents: basePrice,
          stock_quantity: stock2,
          reserved_quantity: 0,
          available_stock: stock2,
        },
      ],
      updated_at: BASE_TIMESTAMP,
    });

    if (i <= 550) {
      reviews.push({
        id: i,
        product_id: i,
        author_name: i === 2 ? xssProbe : `Reviewer ${i}`,
        rating: ((i % 5) + 1) as 1 | 2 | 3 | 4 | 5,
        title: i === 1 ? unbroken220 : `Review #${i}`,
        body: i === 2 ? xssProbe : `Stress test review body for product #${i} 🇰🇭`,
        is_verified_purchase: i % 2 === 0,
        is_approved: true,
        created_at: new Date(Date.parse(BASE_TIMESTAMP) - i * 60000).toISOString(),
        updated_at: BASE_TIMESTAMP,
      });
    }
  }

  const orders: RawFirestoreDocument[] = [];
  const payments: RawFirestoreDocument[] = [];
  for (let i = 1; i <= 100; i += 1) {
    const num = `RST-STRESS-${String(i).padStart(4, '0')}`;
    const province = CAMBODIA_PROVINCES[i % CAMBODIA_PROVINCES.length] ?? 'Phnom Penh';
    const totalCents = 120000 + i * 1000;
    orders.push({
      id: i,
      number: num,
      status: i % 3 === 0 ? 'pending_payment' : 'paid',
      currency: i % 2 === 0 ? 'USD' : 'KHR',
      exchange_rate: 4100,
      subtotal_cents: totalCents,
      discount_cents: 0,
      discount_code: null,
      shipping_fee_cents: 0,
      shipping_method: 'standard',
      total_cents: totalCents,
      total_charged_currency_amount: i % 2 === 0 ? Math.round((totalCents / 4100) * 100) / 100 : totalCents,
      province,
      items_count: (i % 4) + 1,
      shipping_carrier: 'RESET Express',
      tracking_number: `TRK-${i}`,
      paid_at: BASE_TIMESTAMP,
      shipped_at: null,
      delivered_at: null,
      cancelled_at: null,
      updated_at: BASE_TIMESTAMP,
    });

    payments.push({
      id: i,
      order_id: i,
      order_number: num,
      provider: 'bakong_khqr',
      currency: i % 2 === 0 ? 'USD' : 'KHR',
      amount: i % 2 === 0 ? Math.round((totalCents / 4100) * 100) / 100 : totalCents,
      status: i % 3 === 0 ? 'pending' : 'paid',
      expires_at: new Date(Date.now() + 300000).toISOString(),
      paid_at: i % 3 === 0 ? null : BASE_TIMESTAMP,
      updated_at: BASE_TIMESTAMP,
    });
  }

  const discounts: RawFirestoreDocument[] = [...demo.discounts];
  for (let i = 5; i <= 20; i += 1) {
    discounts.push({
      id: i,
      code: `STRESS${i}`,
      type: i % 2 === 0 ? 'percentage' : 'fixed_amount',
      value: i % 2 === 0 ? 15 : 25000,
      min_spend_cents: 50000,
      max_uses: 1000,
      used_count: i,
      starts_at: null,
      expires_at: null,
      is_active: true,
      updated_at: BASE_TIMESTAMP,
    });
  }

  return {
    categories,
    products,
    discounts,
    settings: demo.settings,
    reviews,
    orders,
    payments,
  };
}

export function createScenarioDataset(scenario: SeedScenarioName): TriScenarioDataset {
  switch (scenario) {
    case 'clean':
      return createCleanDataset();
    case 'demo':
      return createDemoDataset();
    case 'stress':
      return createStressDataset();
  }
}
