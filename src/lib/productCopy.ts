import { getBoxType } from "@/lib/data/boxTypes";
import { modelCode } from "@/lib/modelColours";
import type { Locale } from "@/i18n/config";
import type { Style } from "@/lib/types";

/**
 * Search titles in every language, and the German and French product prose.
 *
 * Generated from what the product is (type, material, colour, box), so a new product gets
 * both without anyone translating it. A shoe or colour not listed here returns undefined and
 * the caller falls back to the English text: better no German page than a wrong one.
 */
type Kind =
  | "groom" | "formalLoafer" | "formal" | "boot" | "suedeSneaker" | "sneaker"
  | "suedeBoat" | "boat" | "espadrille" | "loafer" | "sandal";

type KindStyle = Pick<Style, "name" | "category">;

function kindOf(style: KindStyle): Kind | undefined {
  const name = style.name.toLowerCase();
  const suede = name.includes("suede");
  if (name.includes("groom")) return "groom";
  if (name.includes("sandal")) return "sandal";
  if (name.includes("sneaker")) return suede ? "suedeSneaker" : "sneaker";
  // These three have leather copy only.
  if (name.includes("boat")) return suede ? "suedeBoat" : "boat";
  if (suede) return undefined;
  if (name.includes("espadrille")) return "espadrille";
  if (name.includes("formal loafer")) return "formalLoafer";
  if (name.includes("loafer")) return "loafer";
  if (name.includes("boot")) return "boot";
  if (name.includes("formal")) return "formal";
  return undefined;
}

type Words = Record<Locale, string>;
const COLOURS: Record<string, Words> = {
  BLACK: { en: "Black", de: "Schwarz", fr: "noir", el: "Μαύρο" },
  BROWN: { en: "Brown", de: "Braun", fr: "marron", el: "Καφέ" },
  // "Taba" means nothing to a buyer outside Greece; the product's own name still carries it.
  TABA: { en: "Tan", de: "Cognac", fr: "cognac", el: "Ταμπά" },
  TAN: { en: "Tan", de: "Cognac", fr: "cognac", el: "Κάμελ" },
  "TAN BROWN": { en: "Tan Brown", de: "Hellbraun", fr: "marron clair", el: "Ανοιχτό Καφέ" },
  BEIGE: { en: "Beige", de: "Beige", fr: "beige", el: "Μπεζ" },
  BLUE: { en: "Blue", de: "Blau", fr: "bleu", el: "Μπλε" },
  GREY: { en: "Grey", de: "Grau", fr: "gris", el: "Γκρι" },
  "GREEN SUEDE": { en: "Green Suede", de: "Grün", fr: "vert", el: "Πράσινο Καστόρι" },
};

function colourOf(style: Pick<Style, "colorways">): Words | undefined {
  return COLOURS[(style.colorways[0]?.name ?? "").trim().toUpperCase()];
}

/** The search phrase for each kind. EN takes the colour in front, the others behind a comma or noun. */
const NOUN: Record<Kind, Words> = {
  groom: { en: "Leather Groom Shoes", de: "Hochzeitsschuhe Herren", fr: "Chaussures de mariage homme", el: "Παπούτσι Γαμπρού" },
  formalLoafer: { en: "Formal Leather Loafers", de: "Business-Loafer Herren", fr: "Mocassins habillés homme", el: "Επίσημο Loafer" },
  formal: { en: "Leather Dress Shoes", de: "Herren Business-Schuhe", fr: "Chaussures de ville homme", el: "Επίσημο Δετό Δερμάτινο" },
  boot: { en: "Leather Ankle Boots", de: "Herren Lederstiefeletten", fr: "Bottines cuir homme", el: "Μποτάκι Δερμάτινο" },
  suedeSneaker: { en: "Suede Sneakers", de: "Herren Veloursleder-Sneaker", fr: "Sneakers daim homme", el: "Sneaker Καστόρι" },
  sneaker: { en: "Leather Sneakers", de: "Herren Ledersneaker", fr: "Sneakers cuir homme", el: "Sneaker Δερμάτινο" },
  suedeBoat: { en: "Suede Boat Shoes", de: "Herren Bootsschuhe Velours", fr: "Chaussures bateau daim homme", el: "Boat Καστόρι" },
  boat: { en: "Leather Boat Shoes", de: "Herren Bootsschuhe Leder", fr: "Chaussures bateau cuir homme", el: "Boat Δερμάτινο" },
  espadrille: { en: "Leather Espadrilles", de: "Herren Leder-Espadrilles", fr: "Espadrilles cuir homme", el: "Εσπαντρίγια Δερμάτινη" },
  loafer: { en: "Leather Loafers", de: "Herren Leder-Loafer", fr: "Mocassins cuir homme", el: "Loafer Δερμάτινο" },
  sandal: { en: "Leather Sandals", de: "Herren Ledersandalen", fr: "Sandales cuir homme", el: "Σανδάλι Δερμάτινο" },
};

function nounFor(kind: Kind, style: Style, locale: Locale): string {
  const noun = NOUN[kind][locale];
  // "Green Suede" is a colour name that already says the material.
  if (colourOf(style)?.en.includes("Suede")) {
    if (locale === "en") return noun.replace("Leather ", "");
    if (locale === "el") return noun.replace("Δερμάτινο", "").trim();
  }
  if (style.gender === "unisex") return noun.replace("Herren ", "Unisex ").replace(" homme", " mixtes");
  return noun;
}

/** "Men's Black Leather Dress Shoes Wholesale | CHUK1" */
export function productTitle(style: Style, locale: Locale): string | undefined {
  const kind = kindOf(style);
  const colour = colourOf(style);
  if (!kind || !colour) return undefined;
  const model = modelCode(style);
  const noun = nounFor(kind, style, locale);
  const base = {
    en: `${style.gender === "unisex" ? "Unisex" : "Men's"} ${colour.en} ${noun} Wholesale | ${model}`,
    de: `${noun} ${colour.de} ${model} | Großhandel`,
    fr: `${noun}, ${colour.fr} ${model} | Grossiste`,
    el: `${noun} ${colour.el} ${model} | Χονδρική`,
  }[locale];
  const branded = locale === "en" ? `${base} | Hector` : `${base} Hector`;
  return branded.length <= 60 ? branded : base;
}

function box(style: Style): { pairs: number; from: string; to: string } | undefined {
  // Describes a single box, so only when the style really ships in one.
  if (style.availableBoxTypes.length !== 1) return undefined;
  const type = getBoxType(style.availableBoxTypes[0]);
  const sizes = Object.keys(type.sizeBreakdown).sort();
  return { pairs: type.totalPairs, from: sizes[0], to: sizes[sizes.length - 1] };
}

/** The search snippet: what it is, how it is sold, who can buy it. */
export function productMetaDescription(style: Style, locale: Locale): string | undefined {
  const kind = kindOf(style);
  const colour = colourOf(style);
  const b = box(style);
  if (!kind || !colour || !b) return undefined;
  const model = modelCode(style);
  const noun = nounFor(kind, style, locale);
  return {
    en: `${style.gender === "unisex" ? "Unisex" : "Men's"} ${colour.en.toLowerCase()} ${noun.toLowerCase()}, style ${model}, wholesale for shoe shops. Boxes of ${b.pairs} pairs, EU ${b.from}–${b.to}. See trade terms.`,
    de: `${noun} ${colour.de}, Modell ${model}, im Großhandel für Schuhgeschäfte. Karton mit ${b.pairs} Paar, EU ${b.from}–${b.to}. Händlerkonto anfragen.`,
    fr: `${noun}, ${colour.fr}, modèle ${model}, en gros pour les magasins. Carton de ${b.pairs} paires, du ${b.from} au ${b.to}. Demandez un compte pro.`,
    el: `${noun} σε ${colour.el.toLowerCase()}, μοντέλο ${model}. Χονδρική για καταστήματα, σε κιβώτιο ${b.pairs} ζευγαριών, νούμερα ${b.from}–${b.to}.`,
  }[locale];
}

interface Prose { tagline: string; body: string[]; features: string[]; materials: string[] }

const DE_LEATHER = ["Obermaterial aus echtem Leder", "Atmungsaktives Futter", "Rutschfeste Laufsohle"];
const FR_LEATHER = ["Tige en cuir véritable", "Doublure respirante", "Semelle antidérapante"];
const DE_COMMON = ["Weich gepolstertes Fußbett", "Atmungsaktives Innenfutter"];
const FR_COMMON = ["Semelle intérieure souple et confortable", "Doublure intérieure respirante"];

const DE: Record<Kind, Prose> = {
  groom: {
    tagline: "Eleganter Hochzeitsschuh aus echtem Leder, gepolstert für die vielen Stunden eines Hochzeitstags.",
    body: ["Ein Schuh für den Bräutigam, der von der Trauung bis zum letzten Tanz bequem bleibt. Echtes Leder mit glattem Finish gibt ihm den passenden Auftritt.", "Das gepolsterte Fußbett und das atmungsaktive Futter helfen an langen Tagen, die rutschfeste Sohle gibt auf Stein wie auf der Tanzfläche sicheren Halt. Auch nach der Hochzeit ein guter Anzugschuh."],
    features: ["Obermaterial aus echtem Leder", "Elegante Form für festliche Anlässe", ...DE_COMMON, "Rutschfeste Laufsohle"],
    materials: DE_LEATHER,
  },
  formalLoafer: {
    tagline: "Business-Loafer aus echtem Leder zum Hineinschlüpfen: für Büro, Hochzeiten und festliche Anlässe.",
    body: ["Ein eleganter Loafer aus echtem Leder mit schlanker Form und glattem Finish. Er passt zum Anzug ebenso wie zu einem legeren Business-Outfit.", "Gepolsterte Innensohle und atmungsaktives Futter sorgen für Komfort an langen Arbeitstagen. Ohne Schnürung ist er schnell angezogen."],
    features: ["Obermaterial aus echtem Leder", "Klassischer Schlupfschuh", ...DE_COMMON, "Robuste, rutschfeste Laufsohle"],
    materials: ["Echtes Leder", "Gummisohle"],
  },
  formal: {
    tagline: "Klassischer Schnürschuh aus echtem Leder: für Büro, Feierlichkeiten und jeden Anzug.",
    body: ["Ein klassischer Herrenschuh mit klaren Linien. Echtes Leder und glattes Finish machen ihn zum passenden Begleiter für Büro, Feier und Geschäftstermin.", "Gepolstertes Fußbett und atmungsaktives Futter halten lange Tage angenehm, die robuste Sohle gibt sicheren Halt. Die Schnürung lässt sich genau anpassen."],
    features: ["Obermaterial aus echtem Leder", "Zeitlose Form zum Schnüren", ...DE_COMMON, "Robuste, rutschfeste Laufsohle"],
    materials: DE_LEATHER,
  },
  boot: {
    tagline: "Elegante Stiefelette aus echtem Leder: fein genug fürs Büro, robust genug für jeden Wintertag.",
    body: ["Eine klar geschnittene Stiefelette aus echtem Leder, die unter der Anzughose genauso gut sitzt wie zu Chino oder Jeans.", "Gepolstertes Fußbett und atmungsaktives Futter sorgen an langen Tagen für Komfort, die rutschfeste Sohle gibt auf nassem Pflaster Halt."],
    features: ["Obermaterial aus echtem Leder", "Knöchelhohe, elegante Form", ...DE_COMMON, "Robuste, rutschfeste Laufsohle"],
    materials: DE_LEATHER,
  },
  suedeSneaker: {
    tagline: "Flacher Sneaker aus Veloursleder mit robuster Gummisohle: weiche Optik für jeden Tag.",
    body: ["Veloursleder gibt diesem schlichten, flachen Sneaker mehr Wärme und Struktur als ein gewöhnlicher Ledersneaker.", "Das gepolsterte Fußbett federt lange Tage auf hartem Boden ab, das Futter ist atmungsaktiv und die Gummisohle griffig."],
    features: ["Weiches, gebürstetes Veloursleder", "Schlichte, flache Form", ...DE_COMMON, "Griffige Gummisohle"],
    materials: ["Obermaterial aus Veloursleder", "Atmungsaktives Futter", "Gummisohle"],
  },
  sneaker: {
    tagline: "Schlichter, flacher Sneaker aus echtem Leder mit robuster Gummisohle: für Büro, Reise und Wochenende.",
    body: ["Ein schlichter Sneaker aus echtem Leder in klassisch flacher Form. Gepflegt genug fürs Büro, bequem genug für alles danach.", "Das gepolsterte Fußbett federt lange Tage auf hartem Boden ab, das Futter ist atmungsaktiv und die Gummisohle griffig."],
    features: ["Obermaterial aus echtem Leder", "Schlichte, flache Form", ...DE_COMMON, "Griffige Gummisohle"],
    materials: ["Obermaterial aus echtem Leder", "Atmungsaktives Futter", "Gummisohle"],
  },
  suedeBoat: {
    tagline: "Bootsschuh aus Veloursleder mit Schnürdetail: lässig für Frühling und Sommer.",
    body: ["Ein Klassiker für die warme Jahreszeit in weichem Veloursleder. Saubere Nähte und gebürstete Oberfläche geben ihm Charakter.", "Das gepolsterte Fußbett bleibt auch an langen Tagen bequem, atmungsaktives Futter und flexible Sohle sorgen für Luft und Halt."],
    features: ["Weiches, gebürstetes Veloursleder", "Klassische Bootsschuh-Form mit Schnürdetail", ...DE_COMMON, "Flexible, rutschfeste Laufsohle"],
    materials: ["Obermaterial aus Veloursleder", "Atmungsaktives Futter", "Rutschfeste Laufsohle"],
  },
  boat: {
    tagline: "Bootsschuh aus echtem Leder mit Schnürdetail und flexibler Sohle: lässig für Frühling und Sommer.",
    body: ["Ein Klassiker für die warme Jahreszeit aus echtem Leder mit sauberen Nähten. Passt zur Chino genauso wie zu Shorts.", "Das gepolsterte Fußbett bleibt auch an langen Tagen bequem, atmungsaktives Futter und flexible Sohle sorgen für Luft und Halt."],
    features: ["Obermaterial aus echtem Leder", "Klassische Bootsschuh-Form mit Schnürdetail", ...DE_COMMON, "Flexible, rutschfeste Laufsohle"],
    materials: DE_LEATHER,
  },
  espadrille: {
    tagline: "Espadrille aus echtem Leder mit leichter, flexibler Sohle: zum Hineinschlüpfen für Sommer und Urlaub.",
    body: ["Leicht und luftig: ein Sommerklassiker, hier aus echtem Leder statt aus Leinen.", "Das gepolsterte Fußbett und die leichte, flexible Sohle machen ihn von morgens bis abends angenehm. Einfach hineinschlüpfen."],
    features: ["Obermaterial aus echtem Leder", "Leichte, flexible Sommersohle", ...DE_COMMON, "Schlupfschuh"],
    materials: ["Obermaterial aus echtem Leder", "Atmungsaktives Futter", "Leichte Sommersohle"],
  },
  loafer: {
    tagline: "Loafer aus echtem Leder zum Hineinschlüpfen: für Büro, Reise und Wochenende.",
    body: ["Ein unkomplizierter Loafer aus echtem Leder mit sanft gerundeter Form. Passt zum Anzug ebenso wie zur Jeans.", "Gepolstertes Fußbett und atmungsaktives Futter sorgen den ganzen Tag für Komfort, die flexible Sohle für sicheren Halt. Keine Schnürung nötig."],
    features: ["Obermaterial aus echtem Leder", "Bequemer Schlupfschuh", ...DE_COMMON, "Flexible, rutschfeste Laufsohle"],
    materials: DE_LEATHER,
  },
  sandal: {
    tagline: "Offene Ledersandale mit geformtem Fußbett, das das Fußgewölbe stützt: luftig für die warmen Monate.",
    body: ["Eine schlichte, offene Sandale für den Sommer. Die Lederriemen werden mit dem Tragen weicher und passen sich dem Fuß an.", "Das geformte Fußbett stützt das Fußgewölbe an langen Tagen, die rutschfeste Sohle gibt sicheren Halt."],
    features: ["Riemen aus echtem Leder", "Geformtes, gepolstertes Fußbett", "Luftige, offene Form", "Robuste, rutschfeste Laufsohle"],
    materials: ["Riemen aus echtem Leder", "Geformtes, gepolstertes Fußbett", "Rutschfeste Laufsohle"],
  },
};

const FR: Record<Kind, Prose> = {
  groom: {
    tagline: "Chaussure de mariage élégante en cuir véritable, confortable pendant toute la journée de la cérémonie.",
    body: ["Une chaussure pensée pour le marié, confortable de la cérémonie à la dernière danse. Le cuir véritable et sa finition lisse lui donnent toute son allure.", "La semelle intérieure souple et la doublure respirante aident à tenir la journée, et la semelle antidérapante reste sûre sur la pierre comme sur la piste de danse. Elle se porte encore très bien après le mariage."],
    features: ["Tige en cuir véritable", "Ligne élégante pour les grandes occasions", ...FR_COMMON, "Semelle antidérapante"],
    materials: FR_LEATHER,
  },
  formalLoafer: {
    tagline: "Mocassin habillé en cuir véritable, facile à enfiler : pour le bureau, les mariages et les cérémonies.",
    body: ["Un mocassin élégant en cuir véritable, à la ligne fine et à la finition lisse. Il accompagne aussi bien un costume qu'une tenue plus décontractée.", "La semelle intérieure souple et la doublure respirante assurent le confort des longues journées. Sans lacets, il s'enfile en un geste."],
    features: ["Tige en cuir véritable", "Mocassin classique sans lacets", ...FR_COMMON, "Semelle résistante et antidérapante"],
    materials: ["Cuir véritable", "Semelle en caoutchouc"],
  },
  formal: {
    tagline: "Chaussure de ville à lacets en cuir véritable : pour le bureau, les cérémonies et tous les costumes.",
    body: ["Une chaussure de ville classique aux lignes nettes. Cuir véritable et finition lisse : elle convient au bureau, aux cérémonies et aux rendez-vous.", "La semelle intérieure souple et la doublure respirante rendent les longues journées agréables, et la semelle résistante assure une bonne adhérence. Le laçage permet un ajustement précis."],
    features: ["Tige en cuir véritable", "Modèle à lacets intemporel", ...FR_COMMON, "Semelle résistante et antidérapante"],
    materials: FR_LEATHER,
  },
  boot: {
    tagline: "Bottine habillée en cuir véritable : assez élégante pour le bureau, assez solide pour l'hiver.",
    body: ["Une bottine en cuir véritable aux lignes nettes, aussi à l'aise sous un pantalon de costume qu'avec un chino ou un jean.", "La semelle intérieure souple et la doublure respirante assurent le confort des longues journées, et la semelle antidérapante tient bien sur sol mouillé."],
    features: ["Tige en cuir véritable", "Ligne habillée à la cheville", ...FR_COMMON, "Semelle résistante et antidérapante"],
    materials: FR_LEATHER,
  },
  suedeSneaker: {
    tagline: "Sneaker basse en cuir suédé, semelle en caoutchouc résistante : une allure plus douce au quotidien.",
    body: ["Le cuir suédé donne à cette sneaker basse et épurée plus de chaleur et de texture qu'un modèle en cuir lisse.", "La semelle intérieure souple amortit les longues journées sur sol dur, la doublure est respirante et la semelle en caoutchouc adhère bien."],
    features: ["Cuir suédé doux, finition brossée", "Ligne basse et épurée", ...FR_COMMON, "Semelle en caoutchouc adhérente"],
    materials: ["Tige en cuir suédé", "Doublure respirante", "Semelle en caoutchouc"],
  },
  sneaker: {
    tagline: "Sneaker basse et épurée en cuir véritable, semelle en caoutchouc : pour le bureau, les voyages et le week-end.",
    body: ["Une sneaker basse et épurée en cuir véritable. Assez soignée pour le bureau, assez confortable pour tout le reste.", "La semelle intérieure souple amortit les longues journées sur sol dur, la doublure est respirante et la semelle en caoutchouc adhère bien."],
    features: ["Tige en cuir véritable", "Ligne basse et épurée", ...FR_COMMON, "Semelle en caoutchouc adhérente"],
    materials: ["Tige en cuir véritable", "Doublure respirante", "Semelle en caoutchouc"],
  },
  suedeBoat: {
    tagline: "Chaussure bateau en cuir suédé à lacet : décontractée pour le printemps et l'été.",
    body: ["Un classique des beaux jours en cuir suédé tout doux. Les coutures nettes et la finition brossée lui donnent du caractère.", "La semelle intérieure souple reste confortable toute la journée, la doublure est respirante et la semelle flexible tient bien."],
    features: ["Cuir suédé doux, finition brossée", "Ligne bateau classique à lacet", ...FR_COMMON, "Semelle flexible et antidérapante"],
    materials: ["Tige en cuir suédé", "Doublure respirante", "Semelle antidérapante"],
  },
  boat: {
    tagline: "Chaussure bateau en cuir véritable, lacet et semelle flexible : décontractée pour le printemps et l'été.",
    body: ["Un classique des beaux jours en cuir véritable, aux coutures nettes. Il va aussi bien avec un chino qu'avec un short.", "La semelle intérieure souple reste confortable toute la journée, la doublure est respirante et la semelle flexible tient bien."],
    features: ["Tige en cuir véritable", "Ligne bateau classique à lacet", ...FR_COMMON, "Semelle flexible et antidérapante"],
    materials: FR_LEATHER,
  },
  espadrille: {
    tagline: "Espadrille en cuir véritable, semelle légère et souple : facile à enfiler pour l'été et les vacances.",
    body: ["Légère et respirante : un classique de l'été, ici en cuir véritable plutôt qu'en toile.", "La semelle intérieure confortable et la semelle légère et souple se portent du matin au soir. Elle s'enfile sans lacets."],
    features: ["Tige en cuir véritable", "Semelle d'été légère et souple", ...FR_COMMON, "Sans lacets"],
    materials: ["Tige en cuir véritable", "Doublure respirante", "Semelle d'été légère"],
  },
  loafer: {
    tagline: "Mocassin en cuir véritable, facile à enfiler : pour le bureau, les voyages et le week-end.",
    body: ["Un mocassin facile à porter en cuir véritable, à la ligne légèrement arrondie. Il va aussi bien avec un costume qu'avec un jean.", "La semelle intérieure souple et la doublure respirante assurent le confort toute la journée, et la semelle flexible une bonne adhérence. Pas de lacets."],
    features: ["Tige en cuir véritable", "Mocassin facile à enfiler", ...FR_COMMON, "Semelle flexible et antidérapante"],
    materials: FR_LEATHER,
  },
  sandal: {
    tagline: "Sandale ouverte en cuir, semelle intérieure anatomique qui soutient la voûte plantaire : pour les mois chauds.",
    body: ["Une sandale ouverte et simple pour l'été. Les brides en cuir s'assouplissent et s'adaptent au pied avec le temps.", "La semelle intérieure anatomique soutient la voûte plantaire, et la semelle antidérapante assure une bonne tenue."],
    features: ["Brides en cuir véritable", "Semelle intérieure anatomique et souple", "Forme ouverte et aérée", "Semelle résistante et antidérapante"],
    materials: ["Brides en cuir véritable", "Semelle intérieure anatomique", "Semelle antidérapante"],
  },
};

/** German or French prose for a product, or undefined when its type isn't covered above. */
export function productProse(style: KindStyle, locale: Locale): { tagline: string; description: string; features: string[]; materials: string[] } | undefined {
  if (locale !== "de" && locale !== "fr") return undefined;
  const kind = kindOf(style);
  if (!kind) return undefined;
  const prose = (locale === "de" ? DE : FR)[kind];
  return { tagline: prose.tagline, description: prose.body.map((p) => `<p>${p}</p>`).join(""), features: prose.features, materials: prose.materials };
}

/** The languages this product has a page of its own in; any other canonicalises to English. */
export function productLocales(style: KindStyle): readonly Locale[] {
  return kindOf(style) ? ["en", "de", "fr", "el"] : ["en", "el"];
}
