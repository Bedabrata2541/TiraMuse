/* TiraMuse catalog: varieties, configurator options and the Build-Your-Own step catalog.
   All prices are in Indian Rupees (INR). */

export type VarietyId = 'velvet' | 'roseberry' | 'matcha' | 'cherry'

export type GarnishKind =
  | 'coffeeBean'
  | 'goldBean'
  | 'chocoCurl'
  | 'whiteCurl'
  | 'chocoShard'
  | 'biscuit'
  | 'strawberry'
  | 'raspberry'
  | 'rosePetal'
  | 'pistachio'
  | 'cherry'
  | 'cocoaPuff'
  | 'matchaPuff'

export type OrbitKind = GarnishKind | 'syrupArc' | 'spoon'

export type SpongeVariant = 'classic' | 'cocoa' | 'matcha'
export type SwirlStyle = 'veil' | 'ribbon' | 'marble'

export interface VarietyPalette {
  bgCenter: string
  bgMid: string
  bgEdge: string
  ink: string
  inkSoft: string
  wordmark: string
  accent: string
  accentDeep: string
  rim: string
  dark: boolean
  panelBg: string
  panelBorder: string
  chipActiveBg: string
  chipActiveInk: string
  hairline: string
}

export interface VarietyRecipe {
  sponge: SpongeVariant
  soakTint: string
  soakPool: string
  cream: string
  creamSpecks: boolean
  swirlA: string
  swirlB: string
  swirlStyle: SwirlStyle
  dust: string
  syrup: string
  garnish: GarnishKind[]
  orbit: OrbitKind[]
}

export interface Variety {
  id: VarietyId
  index: string
  name: string
  price: number
  backdrop: string
  tagline: string
  description: string
  ingredients: string[]
  notes: string[]
  specs: { label: string; value: string }[]
  weight: string
  palette: VarietyPalette
  recipe: VarietyRecipe
  illus: { sponge: string; cream: string; swirl: string | null; dust: string; garnish: string }
}

export const VARIETIES: Variety[] = [
  {
    id: 'velvet',
    index: '01',
    name: 'Classic Velvet',
    price: 299,
    backdrop: 'VELVET',
    tagline: 'Rich, silky, unmistakably Venetian.',
    description:
      'Espresso-soaked savoiardi under a cloud of vanilla-bean mascarpone, finished with a velvet crest of 70% Dutch cocoa.',
    ingredients: ['Savoiardi', 'Mascarpone', '70% Cacao'],
    notes: ['Dark roast espresso', 'Madagascar vanilla', 'Bittersweet cocoa'],
    specs: [
      { label: 'Serve', value: '4°C Chilled' },
      { label: 'Texture', value: 'Velvet' },
      { label: 'Layers', value: 'Five' },
      { label: 'Pairs with', value: 'Cold Espresso' },
    ],
    weight: '180 g',
    palette: {
      bgCenter: '#FCECEF',
      bgMid: '#F6D6DC',
      bgEdge: '#E4AEBC',
      ink: '#2A1417',
      inkSoft: '#623B40',
      wordmark: 'rgba(253, 247, 243, 0.86)',
      accent: '#D9859A',
      accentDeep: '#B54F69',
      rim: '#FFE3EA',
      dark: false,
      panelBg: 'rgba(253, 245, 247, 0.62)',
      panelBorder: 'rgba(255, 255, 255, 0.72)',
      chipActiveBg: '#2A1417',
      chipActiveInk: '#FDF7F3',
      hairline: 'rgba(42, 20, 23, 0.16)',
    },
    recipe: {
      sponge: 'classic',
      soakTint: '#8A5A44',
      soakPool: '#2B140B',
      cream: '#F7F1E6',
      creamSpecks: true,
      swirlA: '#5A3022',
      swirlB: '#F4EBDD',
      swirlStyle: 'veil',
      dust: '#3E1E16',
      syrup: '#3A1A10',
      garnish: ['chocoCurl', 'coffeeBean', 'coffeeBean', 'coffeeBean', 'biscuit'],
      orbit: ['coffeeBean', 'biscuit', 'chocoCurl', 'coffeeBean', 'syrupArc', 'coffeeBean', 'chocoCurl', 'coffeeBean'],
    },
    illus: { sponge: '#8A5A3C', cream: '#F7F1E6', swirl: null, dust: '#3E1E16', garnish: '#2A130C' },
  },
  {
    id: 'roseberry',
    index: '02',
    name: 'Roseberry Silk',
    price: 329,
    backdrop: 'BLUSH',
    tagline: 'Bright berry, soft rose, velvet cream.',
    description:
      'Rose cold-brew savoiardi beneath blush mascarpone, rippled with ruby raspberry coulis and a freeze-dried berry crest.',
    ingredients: ['Raspberry', 'Rose Water', 'Mascarpone'],
    notes: ['Ruby raspberry', 'Damask rose', 'Cold brew'],
    specs: [
      { label: 'Serve', value: '4°C Chilled' },
      { label: 'Texture', value: 'Silken' },
      { label: 'Layers', value: 'Six' },
      { label: 'Pairs with', value: 'Rose Tonic' },
    ],
    weight: '185 g',
    palette: {
      bgCenter: '#FBE1E8',
      bgMid: '#F3C2CE',
      bgEdge: '#DA8BA1',
      ink: '#3A0F1C',
      inkSoft: '#6E2B3E',
      wordmark: 'rgba(255, 244, 246, 0.84)',
      accent: '#C9536F',
      accentDeep: '#A3173A',
      rim: '#FFD3DE',
      dark: false,
      panelBg: 'rgba(253, 240, 244, 0.6)',
      panelBorder: 'rgba(255, 255, 255, 0.7)',
      chipActiveBg: '#3A0F1C',
      chipActiveInk: '#FFF4F6',
      hairline: 'rgba(58, 15, 28, 0.18)',
    },
    recipe: {
      sponge: 'classic',
      soakTint: '#B57C82',
      soakPool: '#5A1A26',
      cream: '#F8DCE1',
      creamSpecks: false,
      swirlA: '#9E1236',
      swirlB: '#F6D3DA',
      swirlStyle: 'ribbon',
      dust: '#B83B5E',
      syrup: '#A3173A',
      garnish: ['strawberry', 'raspberry', 'raspberry', 'rosePetal', 'rosePetal', 'raspberry'],
      orbit: ['strawberry', 'raspberry', 'rosePetal', 'syrupArc', 'raspberry', 'strawberry', 'rosePetal', 'raspberry'],
    },
    illus: { sponge: '#A8706A', cream: '#F8DCE1', swirl: '#A3173A', dust: '#B83B5E', garnish: '#C8102E' },
  },
  {
    id: 'matcha',
    index: '03',
    name: 'Uji Matcha Cloud',
    price: 349,
    backdrop: 'CLOUD',
    tagline: 'Earthy ceremonial green, cloud-light finish.',
    description:
      'Ceremonial matcha-soaked sponge, honey-yuzu whipped mascarpone with a marbled green ribbon and stone-ground Uji dusting.',
    ingredients: ['Uji Matcha', 'Honey-Yuzu', 'Pistachio'],
    notes: ['Ceremonial matcha', 'Wildflower honey', 'Yuzu zest'],
    specs: [
      { label: 'Serve', value: '5°C Chilled' },
      { label: 'Texture', value: 'Cloud' },
      { label: 'Layers', value: 'Five' },
      { label: 'Pairs with', value: 'Iced Hojicha' },
    ],
    weight: '175 g',
    palette: {
      bgCenter: '#FBF0F1',
      bgMid: '#F4DDE1',
      bgEdge: '#CFD8C3',
      ink: '#2A1417',
      inkSoft: '#4E5A3A',
      wordmark: 'rgba(255, 252, 247, 0.9)',
      accent: '#8EA46B',
      accentDeep: '#5C7C38',
      rim: '#F1FFE4',
      dark: false,
      panelBg: 'rgba(250, 247, 242, 0.62)',
      panelBorder: 'rgba(255, 255, 255, 0.74)',
      chipActiveBg: '#2F3B22',
      chipActiveInk: '#FBF8EE',
      hairline: 'rgba(42, 20, 23, 0.15)',
    },
    recipe: {
      sponge: 'matcha',
      soakTint: '#9BAA78',
      soakPool: '#3E4F22',
      cream: '#FAF6E8',
      creamSpecks: false,
      swirlA: '#8FAE5E',
      swirlB: '#F6F2DF',
      swirlStyle: 'marble',
      dust: '#5C7C38',
      syrup: '#D9A13B',
      garnish: ['whiteCurl', 'pistachio', 'pistachio', 'pistachio', 'whiteCurl', 'pistachio'],
      orbit: ['whiteCurl', 'pistachio', 'biscuit', 'syrupArc', 'pistachio', 'whiteCurl', 'pistachio', 'pistachio'],
    },
    illus: { sponge: '#7E8F4E', cream: '#FAF6E8', swirl: '#A9C27A', dust: '#5C7C38', garnish: '#F3E9D2' },
  },
  {
    id: 'cherry',
    index: '04',
    name: 'Dark Cherry Amaretto',
    price: 379,
    backdrop: 'WICKED',
    tagline: 'Deep, dark, a little wicked.',
    description:
      'Amaretto-espresso sponge, black-cherry marbled mascarpone with a glossy syrup ribbon and shaved dark chocolate.',
    ingredients: ['Dark Cherry', 'Amaretto', '70% Cacao'],
    notes: ['Black cherry', 'Toasted almond', 'Dark chocolate'],
    specs: [
      { label: 'Serve', value: '4°C Chilled' },
      { label: 'Texture', value: 'Dense' },
      { label: 'Layers', value: 'Six' },
      { label: 'Pairs with', value: 'Amaro Neat' },
    ],
    weight: '190 g',
    palette: {
      bgCenter: '#6E1B2F',
      bgMid: '#531121',
      bgEdge: '#29060E',
      ink: '#FFF4F6',
      inkSoft: 'rgba(255, 228, 234, 0.78)',
      wordmark: 'rgba(255, 244, 246, 0.1)',
      accent: '#F4B6C4',
      accentDeep: '#F4B6C4',
      rim: '#F4B6C4',
      dark: true,
      panelBg: 'rgba(110, 24, 44, 0.55)',
      panelBorder: 'rgba(244, 182, 196, 0.26)',
      chipActiveBg: '#F4B6C4',
      chipActiveInk: '#3E0C18',
      hairline: 'rgba(255, 228, 234, 0.2)',
    },
    recipe: {
      sponge: 'cocoa',
      soakTint: '#9A6A55',
      soakPool: '#24060D',
      cream: '#EFD3DA',
      creamSpecks: true,
      swirlA: '#3E0612',
      swirlB: '#E9C3CC',
      swirlStyle: 'ribbon',
      dust: '#3A1418',
      syrup: '#4A0716',
      garnish: ['cherry', 'chocoShard', 'chocoShard', 'chocoShard', 'chocoCurl'],
      orbit: ['cherry', 'chocoShard', 'syrupArc', 'cherry', 'chocoShard', 'cherry', 'chocoCurl', 'cherry'],
    },
    illus: { sponge: '#5E3520', cream: '#EFD3DA', swirl: '#3E0612', dust: '#3A1418', garnish: '#5A0715' },
  },
]

/* ---------------- Hero configurator ---------------- */

export type SizeId = '250' | '350' | 'gift'
export type SoakId = 'espresso' | 'decaf' | 'rose'
export type CreamId = 'cloudy' | 'velvet' | 'dense'
export type SweetId = 'less' | 'classic' | 'extra'
export type FinishId = 'crest' | 'curls' | 'goldBean' | 'berries'

export interface Option<T extends string> {
  id: T
  label: string
  delta: number
}

export const SIZE_OPTIONS: Option<SizeId>[] = [
  { id: '250', label: '250 ml', delta: 0 },
  { id: '350', label: '350 ml', delta: 60 },
  { id: 'gift', label: 'Gift Box', delta: 120 },
]

export const SOAK_OPTIONS: (Option<SoakId> & { tint: string })[] = [
  { id: 'espresso', label: 'House Espresso', delta: 0, tint: '#8A5A44' },
  { id: 'decaf', label: 'Decaf', delta: 0, tint: '#A88066' },
  { id: 'rose', label: 'Rose Cold Brew', delta: 30, tint: '#B57C82' },
]

export const CREAM_OPTIONS: (Option<CreamId> & { caption: string })[] = [
  { id: 'cloudy', label: 'Cloudy', delta: 0, caption: 'Cloudy: whipped airy, melts the moment it meets the spoon.' },
  { id: 'velvet', label: 'Classic Velvet', delta: 0, caption: 'Velvet: holds a clean spoon ribbon.' },
  { id: 'dense', label: 'Dense', delta: 20, caption: 'Dense: cheesecake-close, stands tall on its own.' },
]

export const SWEET_OPTIONS: Option<SweetId>[] = [
  { id: 'less', label: 'Less', delta: 0 },
  { id: 'classic', label: 'Classic', delta: 0 },
  { id: 'extra', label: 'Extra', delta: 0 },
]

export const FINISH_OPTIONS: Option<FinishId>[] = [
  { id: 'crest', label: 'Extra powder crest', delta: 25 },
  { id: 'curls', label: 'Dark chocolate curls', delta: 20 },
  { id: 'goldBean', label: 'Gold-dusted espresso bean', delta: 15 },
  { id: 'berries', label: 'Fresh berry crown', delta: 40 },
]

export interface HeroConfig {
  size: SizeId
  soak: SoakId
  cream: CreamId
  sweetness: SweetId
  finish: FinishId[]
}

export const DEFAULT_CONFIG: HeroConfig = {
  size: '250',
  soak: 'espresso',
  cream: 'velvet',
  sweetness: 'classic',
  finish: [],
}

export function configPrice(v: Variety, c: HeroConfig): number {
  const size = SIZE_OPTIONS.find((o) => o.id === c.size)?.delta ?? 0
  const soak = SOAK_OPTIONS.find((o) => o.id === c.soak)?.delta ?? 0
  const cream = CREAM_OPTIONS.find((o) => o.id === c.cream)?.delta ?? 0
  const finish = c.finish.reduce((sum, f) => sum + (FINISH_OPTIONS.find((o) => o.id === f)?.delta ?? 0), 0)
  return v.price + size + soak + cream + finish
}

export function configDetails(c: HeroConfig): string[] {
  const out = [
    SIZE_OPTIONS.find((o) => o.id === c.size)?.label ?? '',
    `${SOAK_OPTIONS.find((o) => o.id === c.soak)?.label ?? ''} soak`,
    `${CREAM_OPTIONS.find((o) => o.id === c.cream)?.label ?? ''} cream`,
    `${SWEET_OPTIONS.find((o) => o.id === c.sweetness)?.label ?? ''} sweetness`,
  ]
  c.finish.forEach((f) => {
    const o = FINISH_OPTIONS.find((x) => x.id === f)
    if (o) out.push(o.label)
  })
  return out
}

/* ---------------- Build-Your-Own step catalog ---------------- */

export type BuilderStepId = 'base' | 'soak' | 'cream' | 'swirl' | 'dust' | 'crown'

export interface BuilderChoice {
  id: string
  label: string
  color: string
  accent?: string
}

export interface BuilderStep {
  id: BuilderStepId
  num: string
  label: string
  crumb: string
  watermark: string
  action: string
  price: number
  weight: string
  descriptor: string
  optional?: boolean
  choices: BuilderChoice[]
}

export const BUILDER_STEPS: BuilderStep[] = [
  {
    id: 'base',
    num: '01',
    label: 'Savoiardi',
    crumb: 'SAVOIARDI',
    watermark: 'the base',
    action: 'Add savoiardi',
    price: 80,
    weight: '50 g',
    descriptor: 'Twice-baked sponge fingers, sugar-crusted',
    choices: [
      { id: 'classic', label: 'Classic', color: '#DCA35A' },
      { id: 'cocoa', label: 'Cocoa', color: '#7A4A2E' },
      { id: 'matcha', label: 'Matcha', color: '#9DAE6A' },
    ],
  },
  {
    id: 'soak',
    num: '02',
    label: 'Soak',
    crumb: 'SOAK',
    watermark: 'the pour',
    action: 'Pour soak',
    price: 40,
    weight: '30 ml',
    descriptor: 'Poured slow so every finger drinks it in',
    choices: [
      { id: 'espresso', label: 'House Espresso', color: '#3A1D10', accent: '#8A5A44' },
      { id: 'rose', label: 'Rose Cold Brew', color: '#7A3A46', accent: '#B57C82' },
      { id: 'amaretto', label: 'Amaretto-Style', color: '#8A4A1C', accent: '#B07A50' },
      { id: 'matcha', label: 'Matcha Broth', color: '#4F6A2A', accent: '#9BAA78' },
    ],
  },
  {
    id: 'cream',
    num: '03',
    label: 'Mascarpone',
    crumb: 'MASCARPONE',
    watermark: 'velvet',
    action: 'Pipe mascarpone',
    price: 90,
    weight: '95 g',
    descriptor: 'Whipped to soft peaks with free-range yolks',
    choices: [
      { id: 'vanilla', label: 'Vanilla Bean', color: '#F7F1E6' },
      { id: 'raspberry', label: 'Raspberry Pink', color: '#F4C9D2' },
      { id: 'yuzu', label: 'Honey-Yuzu', color: '#FAF0CF' },
    ],
  },
  {
    id: 'swirl',
    num: '04',
    label: 'Swirl',
    crumb: 'SWIRL',
    watermark: 'the swirl',
    action: 'Swirl ribbon',
    price: 40,
    weight: '25 g',
    descriptor: 'A glossy ribbon traced around the glass',
    optional: true,
    choices: [
      { id: 'raspberry', label: 'Ruby Raspberry', color: '#A3173A' },
      { id: 'cherry', label: 'Dark Cherry', color: '#4A0A1A' },
      { id: 'caramel', label: 'Salted Caramel', color: '#C07A2C' },
      { id: 'matcha', label: 'Matcha Cream', color: '#8FAE5E' },
      { id: 'skip', label: 'Skip', color: 'transparent' },
    ],
  },
  {
    id: 'dust',
    num: '05',
    label: 'Dusting',
    crumb: 'DUSTING',
    watermark: 'the dust',
    action: 'Dust velvet cap',
    price: 30,
    weight: '8 g',
    descriptor: 'Sifted twice for a matte, velvet crest',
    choices: [
      { id: 'cocoa', label: '70% Cocoa', color: '#3E1E16' },
      { id: 'raspberry', label: 'Freeze-Dried Raspberry', color: '#B83B5E' },
      { id: 'matcha', label: 'Uji Matcha', color: '#5C7C38' },
    ],
  },
  {
    id: 'crown',
    num: '06',
    label: 'Crown',
    crumb: 'CROWN',
    watermark: 'enjoy',
    action: 'Place crown',
    price: 50,
    weight: '12 g',
    descriptor: 'The finishing flourish, placed by hand',
    choices: [
      { id: 'beans', label: 'Roasted Coffee Beans', color: '#3B1F13' },
      { id: 'curls', label: 'Dark Chocolate Curls', color: '#2B1410' },
      { id: 'berries', label: 'Fresh Berries', color: '#C8102E' },
      { id: 'petals', label: 'Rose Petals & Pistachio', color: '#F2A7B8', accent: '#93B84A' },
    ],
  },
]

export interface BuiltStep {
  stepId: BuilderStepId
  choiceId: string
}

export function builtStepPrice(s: BuiltStep): number {
  if (s.choiceId === 'skip') return 0
  return BUILDER_STEPS.find((b) => b.id === s.stepId)?.price ?? 0
}

export function choiceOf(s: BuiltStep): BuilderChoice | undefined {
  return BUILDER_STEPS.find((b) => b.id === s.stepId)?.choices.find((c) => c.id === s.choiceId)
}

export const FREE_DELIVERY_THRESHOLD = 999
