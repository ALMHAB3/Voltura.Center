/** Store identity and contact details. Edit here; every page reads from this file. */
export const site = {
  name: "Voltura Center",
  nameAr: "فولتورا سنتر",
  tagline: "لابتوبات، هواتف، إكسسوارات وقطع كمبيوتر بضمان حقيقي وتوصيل لكل ليبيا",
  description:
    "فولتورا سنتر: متجر إلكترونيات في مصراتة. لابتوبات وهواتف وشاشات وقطع كمبيوتر وإكسسوارات، الدفع عند الاستلام أو بالحوالة، والتوصيل لكل المدن الليبية.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  phoneDisplay: "093 169 4345",
  phoneIntl: "+218931694345",
  whatsapp: "218931694345",
  email: "info@volturacenter.ly",
  address: "ليبيا، مصراتة",
  social: {
    instagram: "https://www.instagram.com/voltura_center",
    facebook: "https://www.facebook.com/share/1A88CMeP3q/",
  },
} as const;

export const paymentMethods = {
  cash: {
    label: "الدفع نقداً عند الاستلام",
    short: "كاش عند الاستلام",
    instructions: "ادفع للمندوب عند استلام طلبك.",
  },
  // Account numbers are sent to the customer on WhatsApp when the order is confirmed.
  // To show them on the confirmation page instead, write them into these instructions.
  bank_transfer: {
    label: "حوالة مصرفية",
    short: "حوالة مصرفية",
    instructions: "سنرسل لك بيانات الحساب المصرفي على واتساب عند تأكيد الطلب. حوّل المبلغ ثم أرسل صورة الإيصال في نفس المحادثة.",
  },
  onepay: {
    label: "ون باي (OnePay)",
    short: "ون باي",
    instructions: "سنرسل لك رقم ون باي الخاص بالمتجر على واتساب عند تأكيد الطلب. حوّل المبلغ ثم أرسل صورة العملية في نفس المحادثة.",
  },
  lypay: {
    label: "LyPay",
    short: "LyPay",
    instructions: "سنرسل لك حساب LyPay الخاص بالمتجر على واتساب عند تأكيد الطلب. حوّل المبلغ ثم أرسل صورة العملية في نفس المحادثة.",
  },
} as const;

export type PaymentMethod = keyof typeof paymentMethods;

export const orderStatuses = {
  pending: { label: "بانتظار التأكيد", tone: "warning" },
  confirmed: { label: "تم التأكيد", tone: "info" },
  processing: { label: "قيد التجهيز", tone: "info" },
  shipped: { label: "خرج للتوصيل", tone: "info" },
  delivered: { label: "تم التسليم", tone: "success" },
  cancelled: { label: "ملغي", tone: "danger" },
} as const;

export type OrderStatus = keyof typeof orderStatuses;

/** Delivery is not charged separately at checkout; shown wherever a delivery fee used to appear. */
export const deliveryNote = "سيتم احتسابه مع السعر";

/** Delivery time by region. Each city's region is set in the admin cities page. */
export const deliveryRegions = {
  west: { label: "المنطقة الغربية", days: "من يوم إلى يومين" },
  east: { label: "المنطقة الشرقية", days: "من يومين إلى 4 أيام" },
  south: { label: "المنطقة الجنوبية", days: "من 3 إلى 5 أيام" },
} as const;

export type DeliveryRegion = keyof typeof deliveryRegions;
