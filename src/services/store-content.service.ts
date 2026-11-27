import {
  type Currency,
  type Locale,
  type OrderStatus,
  type OrderStatusColor,
  type PageSummaryDto,
  type PaymentStatus,
  type ProductDetailTabDto,
  type ProductDetailsRawDto,
  type SizeGuideDataDto,
} from '../../contracts/firebase-api.js';
import { formatCents } from '../utils/currency.js';

const ORDER_STATUS_LABELS: Readonly<Record<OrderStatus, { en: string; km: string }>> = {
  pending_payment: { en: 'Pending Payment', km: 'រង់ចាំការទូទាត់' },
  paid: { en: 'Payment Confirmed', km: 'បានទូទាត់រួចរាល់' },
  packed: { en: 'Packed & Ready', km: 'បានវេចខ្ចប់រួចរាល់' },
  shipped: { en: 'Shipped / In Transit', km: 'កំពុងដឹកជញ្ជូន' },
  delivered: { en: 'Delivered', km: 'បានប្រគល់ទំនិញជោគជ័យ' },
  cancelled: { en: 'Cancelled', km: 'បានបោះបង់' },
  expired: { en: 'Expired', km: 'បានផុតកំណត់' },
  refunded: { en: 'Refunded', km: 'បានបង្វិលប្រាក់សងវិញ' },
};

const ORDER_STATUS_COLORS: Readonly<Record<OrderStatus, OrderStatusColor>> = {
  pending_payment: 'warning',
  paid: 'success',
  packed: 'info',
  shipped: 'primary',
  delivered: 'success',
  cancelled: 'danger',
  expired: 'danger',
  refunded: 'danger',
};

const PAYMENT_STATUS_LABELS: Readonly<Record<PaymentStatus, { en: string; km: string }>> = {
  pending: { en: 'Pending', km: 'រង់ចាំការទូទាត់' },
  paid: { en: 'Paid', km: 'បានទូទាត់រួចរាល់' },
  expired: { en: 'Expired', km: 'បានផុតកំណត់' },
  failed: { en: 'Failed', km: 'បរាជ័យ' },
};

export function getOrderStatusLabel(status: OrderStatus, locale: Locale): string {
  return ORDER_STATUS_LABELS[status]?.[locale] ?? status;
}

export function getOrderStatusColor(status: OrderStatus): OrderStatusColor {
  return ORDER_STATUS_COLORS[status] ?? 'gray';
}

export function getPaymentStatusLabel(status: PaymentStatus, locale: Locale): string {
  return PAYMENT_STATUS_LABELS[status]?.[locale] ?? status;
}

export function buildProductDetailTabs(params: {
  descriptionEn: string;
  descriptionKm: string | null;
  details: ProductDetailsRawDto;
  locale: Locale;
  currency: Currency;
  freeShippingThresholdKhr: number;
  exchangeRate: number;
}): ProductDetailTabDto[] {
  const isKm = params.locale === 'km';
  const description =
    isKm && params.descriptionKm && params.descriptionKm.trim() !== ''
      ? params.descriptionKm
      : params.descriptionEn;

  const fabricDefault = isKm
    ? 'កប្បាសសរីរាង្គសាច់ក្រាស់ ១០០% កម្រិតខ្ពស់ និងផ្តល់ផាសុកភាព។'
    : '100% Heavyweight Organic Combed Cotton engineered for lasting structure.';

  const careDefault = isKm
    ? 'បោកគក់ដោយទឹកត្រជាក់ជាមួយពណ៌ស្រដៀងគ្នា និងហាលក្នុងម្លប់។ កុំប្រើម៉ាស៊ីនសម្ងួតក្តៅ។'
    : 'Machine wash cold with like colors, inside out. Hang dry in shade; do not tumble dry.';

  const fitDefault = isKm
    ? 'ទម្រង់បែបធូរល្មម (Boxy & Relaxed Fit) ស្មាធ្លាក់បន្តិច។ ជ្រើសរើសទំហំតូចជាងមួយលេខប្រសិនបើចូលចិត្តរាងរឹប។'
    : 'Relaxed architectural streetwear cut with slightly dropped shoulders. Size down for a closer fit.';

  const freeThresholdFormatted = formatCents(
    params.freeShippingThresholdKhr,
    params.currency,
    params.exchangeRate,
  );

  const shippingDefault = isKm
    ? `ដឹកជញ្ជូនធម្មតា 0 ៛ ទូទាំង ២៥ រាជធានី-ខេត្ត (ឥតគិតថ្លៃលើការបញ្ជាទិញចាប់ពី ${freeThresholdFormatted})។ ដឹកជញ្ជូនរហ័សក្នុងភ្នំពេញ 12,000 ៛។`
    : `Standard nationwide delivery across all 25 Cambodian provinces is 0 ៛ (free shipping threshold ${freeThresholdFormatted}). Express same-day delivery in Phnom Penh is 12,000 ៛.`;

  return [
    {
      key: 'description',
      title: isKm ? 'ការពិពណ៌នា' : 'Description',
      content: description,
    },
    {
      key: 'fabric',
      title: isKm ? 'សាច់ក្រណាត់ និងវត្ថុធាតុដើម' : 'Fabric & Material',
      content: params.details.fabric ?? fabricDefault,
    },
    {
      key: 'care',
      title: isKm ? 'ការថែទាំ និងបោកគក់' : 'Care Instructions',
      content: params.details.care ?? careDefault,
    },
    {
      key: 'fit',
      title: isKm ? 'ទម្រង់កាត់ដេរ' : 'Fit & Sizing',
      content: params.details.fit ?? fitDefault,
    },
    {
      key: 'shipping',
      title: isKm ? 'ការដឹកជញ្ជូន' : 'Shipping & Delivery',
      content: params.details.shipping ?? shippingDefault,
    },
  ];
}

export function buildSizeGuide(locale: Locale): SizeGuideDataDto {
  const isKm = locale === 'km';

  const columns = {
    size: isKm ? 'ទំហំ' : 'Size',
    chest: isKm ? 'ដើមទ្រូង (cm)' : 'Chest (cm)',
    length: isKm ? 'ប្រវែង (cm)' : 'Length (cm)',
    shoulder: isKm ? 'ស្មា (cm)' : 'Shoulder (cm)',
    sleeve: isKm ? 'ប្រវែងដៃអាវ (cm)' : 'Sleeve Length (cm)',
  };

  return {
    title: isKm ? 'រង្វាស់ទំហំសម្លៀកបំពាក់' : 'Garment Measurements',
    subtitle: isKm
      ? 'រង្វាស់ទាំងអស់ត្រូវបានវាស់លើសម្លៀកបំពាក់រាបស្មើ គិតជាសង់ទីម៉ែត្រ (cm)។'
      : 'All measurements are taken flat across the garment in centimeters (cm).',
    fit_note_title: isKm
      ? 'ទម្រង់ពិសេសរបស់យើង៖ រាងធូរល្មម និងទាន់សម័យ'
      : 'Our Signature Fit: Relaxed & Architectural',
    fit_note_body: isKm
      ? 'សម្លៀកបំពាក់ RESET ត្រូវបានរចនាឡើងជាមួយនឹងទម្រង់ស្មាធ្លាក់ និងដើមទ្រូងធំទូលាយល្មម ដើម្បីផ្តល់នូវភាពទាន់សម័យ និងផាសុកភាព។ យើងសូមណែនាំឱ្យជ្រើសរើសទំហំពិតប្រាកដរបស់អ្នកសម្រាប់ទម្រង់បែបធូរស្រួល ឬជ្រើសរើសទំហំតូចជាងមួយលេខប្រសិនបើអ្នកចូលចិត្តទម្រង់រឹបរាងបែបបុរាណ។'
      : 'RESET garments are engineered with relaxed, drop-shoulder silhouettes and wider chests for an effortless streetwear drape. We recommend choosing your true size for our intended relaxed look, or sizing down one size if you prefer a classic, more fitted aesthetic.',
    tip: isKm
      ? 'សម្រាប់ទម្រង់រឹបរាងល្មម យើងសូមណែនាំឱ្យជ្រើសរើសទំហំតូចជាងមួយលេខ។'
      : 'For a more fitted look, we recommend sizing down one full size.',
    tables: [
      {
        id: 'tees',
        title: isKm
          ? 'អាវយឺតសាច់ក្រាស់ និងអាវដៃវែង (cm)'
          : 'Heavyweight T-Shirts & Tops (cm)',
        columns,
        rows: [
          { size: 'S', chest_cm: 54, length_cm: 71, shoulder_cm: 50, sleeve_cm: 22 },
          { size: 'M', chest_cm: 57, length_cm: 74, shoulder_cm: 53, sleeve_cm: 23 },
          { size: 'L', chest_cm: 60, length_cm: 77, shoulder_cm: 56, sleeve_cm: 24 },
          { size: 'XL', chest_cm: 63, length_cm: 80, shoulder_cm: 59, sleeve_cm: 25 },
        ],
      },
      {
        id: 'hoodies',
        title: isKm
          ? 'អាវរងា Hoodies & Crewnecks សាច់ក្រណាត់ French Terry (cm)'
          : 'French Terry Hoodies & Crewnecks (cm)',
        columns,
        rows: [
          { size: 'S', chest_cm: 58, length_cm: 68, shoulder_cm: 54, sleeve_cm: 62 },
          { size: 'M', chest_cm: 61, length_cm: 71, shoulder_cm: 57, sleeve_cm: 64 },
          { size: 'L', chest_cm: 64, length_cm: 74, shoulder_cm: 60, sleeve_cm: 66 },
          { size: 'XL', chest_cm: 67, length_cm: 77, shoulder_cm: 63, sleeve_cm: 68 },
        ],
      },
    ],
    how_to_measure_title: isKm
      ? 'របៀបដែលយើងវាស់ទំហំរាបស្មើ'
      : 'How We Take Flat Measurements',
    how_to_measure: [
      {
        key: 'chest',
        label: isKm ? 'ដើមទ្រូង' : 'Chest',
        description: isKm
          ? 'វាស់កាត់ត្រង់ពីថ្នេរក្លៀកម្ខាងទៅថ្នេរក្លៀកម្ខាងទៀត។'
          : 'Measured straight across the chest from armpit seam to armpit seam.',
      },
      {
        key: 'length',
        label: isKm ? 'ប្រវែង' : 'Length',
        description: isKm
          ? 'វាស់ពីចំណុចខ្ពស់បំផុតនៃកអាវចុះមកក្រោមជាយអាវ។'
          : 'Measured from the highest point of the shoulder collar seam down to the bottom hem.',
      },
      {
        key: 'shoulder',
        label: isKm ? 'ស្មា' : 'Shoulder',
        description: isKm
          ? 'វាស់ពីថ្នេរស្មាម្ខាងទៅថ្នេរស្មាម្ខាងទៀតកាត់ខ្នង។'
          : 'Measured from shoulder seam to shoulder seam straight across the back.',
      },
      {
        key: 'sleeve',
        label: isKm ? 'ដៃអាវ' : 'Sleeve',
        description: isKm
          ? 'វាស់ពីថ្នេរស្មាខាងលើចុះមកដល់ចុងដៃអាវ។'
          : 'Measured from top shoulder seam down to the outer cuff edge.',
      },
    ],
  };
}

export function buildPageSummaries(locale: Locale): PageSummaryDto[] {
  const isKm = locale === 'km';

  return [
    {
      slug: 'about',
      title: isKm ? 'អំពីយើង' : 'About Us',
      subtitle: isKm
        ? 'រាជធានីភ្នំពេញ ប្រទេសកម្ពុជា • បង្កើតឡើងក្នុងឆ្នាំ ២០២៦'
        : 'Phnom Penh, Cambodia • Established 2026',
      endpoint: '/api/v1/pages/about',
    },
    {
      slug: 'faq',
      title: isKm ? 'សំណួរញឹកញាប់' : 'FAQ',
      subtitle: isKm
        ? 'សំណួរញឹកញាប់អំពី KHQR និងការដឹកជញ្ជូន'
        : 'Bakong KHQR payments, nationwide shipping & sizing',
      endpoint: '/api/v1/pages/faq',
    },
    {
      slug: 'shipping',
      title: isKm ? 'ការដឹកជញ្ជូន និងការប្តូរទំនិញ' : 'Shipping & Returns',
      subtitle: isKm
        ? 'គ្របដណ្តប់លើ ២៥ រាជធានី-ខេត្ត'
        : 'Nationwide coverage across all 25 Cambodian provinces',
      endpoint: '/api/v1/pages/shipping',
    },
    {
      slug: 'size-guide',
      title: isKm ? 'តារាងទំហំ' : 'Size Guide',
      subtitle: isKm
        ? 'រង្វាស់ទំហំទាំងអស់ត្រូវបានវាស់លើសម្លៀកបំពាក់រាបស្មើ គិតជាសង់ទីម៉ែត្រ (cm)។'
        : 'All measurements are taken flat across the garment in centimeters (cm).',
      endpoint: '/api/v1/pages/size-guide',
    },
    {
      slug: 'privacy',
      title: isKm ? 'គោលការណ៍ឯកជនភាព' : 'Privacy Policy',
      subtitle: isKm
        ? 'កាលបរិច្ឆេទធ្វើបច្ចុប្បន្នភាពចុងក្រោយ៖ ខែមករា ឆ្នាំ ២០២៦'
        : 'Last Updated: January 2026',
      endpoint: '/api/v1/pages/privacy',
    },
    {
      slug: 'terms',
      title: isKm ? 'លក្ខខណ្ឌប្រើប្រាស់' : 'Terms of Service',
      subtitle: isKm
        ? 'លក្ខខណ្ឌទូទៅនៃការលក់ និងការប្រើប្រាស់'
        : 'Standard Conditions of Sale & Use',
      endpoint: '/api/v1/pages/terms',
    },
  ];
}
