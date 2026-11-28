/**
 * Party-Designs. Jedes Design ist ein Satz CSS-Variablen plus Schriften und Deko.
 * Neue Designs einfach hier ergänzen – mehr ist nicht nötig.
 */
export type Design = {
	id: string;
	name: string;
	category: string;
	/** Deko-Zeichen in der Kopfzeile */
	ornament: string;
	headingFont: FontKey;
	bodyFont: FontKey;
	colors: {
		bg: string;
		bg2: string;
		surface: string;
		text: string;
		muted: string;
		primary: string;
		onPrimary: string;
		accent: string;
	};
	/** Hintergrundmuster */
	pattern?: 'dots' | 'confetti' | 'stars' | 'hearts' | 'waves' | 'none';
};

export const fonts = {
	playfair: "'Playfair Display', Georgia, serif",
	vibes: "'Great Vibes', 'Playfair Display', cursive",
	nunito: "'Nunito', system-ui, sans-serif",
	fredoka: "'Fredoka', 'Nunito', system-ui, sans-serif",
	cinzel: "'Cinzel', Georgia, serif",
	pacifico: "'Pacifico', 'Fredoka', cursive",
	montserrat: "'Montserrat', system-ui, sans-serif"
} as const;
export type FontKey = keyof typeof fonts;

const d = (x: Design) => x;

export const designs: Design[] = [
	// Hochzeit
	d({ id: 'hochzeit-klassisch', name: 'Klassisch Weiß', category: 'Hochzeit', ornament: '❦', headingFont: 'vibes', bodyFont: 'playfair', pattern: 'none',
		colors: { bg: '#fbf8f3', bg2: '#f3ece0', surface: '#ffffff', text: '#3b3127', muted: '#8a7d6c', primary: '#b08d57', onPrimary: '#ffffff', accent: '#d9c3a0' } }),
	d({ id: 'hochzeit-rosegold', name: 'Rosé-Gold', category: 'Hochzeit', ornament: '♡', headingFont: 'vibes', bodyFont: 'nunito', pattern: 'hearts',
		colors: { bg: '#fdf3f1', bg2: '#f7e1dc', surface: '#ffffff', text: '#4a2e2b', muted: '#9a7470', primary: '#c27c6e', onPrimary: '#ffffff', accent: '#e8b4a8' } }),
	d({ id: 'hochzeit-eukalyptus', name: 'Eukalyptus', category: 'Hochzeit', ornament: '❧', headingFont: 'playfair', bodyFont: 'nunito', pattern: 'none',
		colors: { bg: '#f2f5f0', bg2: '#dfe8dc', surface: '#ffffff', text: '#2d3a30', muted: '#6f8273', primary: '#5f7f68', onPrimary: '#ffffff', accent: '#b5c9b2' } }),
	d({ id: 'hochzeit-boho', name: 'Boho Terrakotta', category: 'Hochzeit', ornament: '✿', headingFont: 'vibes', bodyFont: 'montserrat', pattern: 'none',
		colors: { bg: '#f8efe6', bg2: '#eedac6', surface: '#fffaf5', text: '#4b3022', muted: '#94725e', primary: '#b4643f', onPrimary: '#ffffff', accent: '#dfae8a' } }),
	d({ id: 'hochzeit-nachtblau', name: 'Nachtblau & Gold', category: 'Hochzeit', ornament: '✦', headingFont: 'cinzel', bodyFont: 'playfair', pattern: 'stars',
		colors: { bg: '#141b2d', bg2: '#1f2942', surface: '#1b2338', text: '#f4ecd8', muted: '#a9a28e', primary: '#d4af37', onPrimary: '#141b2d', accent: '#3a4668' } }),
	// Verlobung / JGA
	d({ id: 'verlobung', name: 'Verlobung', category: 'Verlobung', ornament: '💍', headingFont: 'vibes', bodyFont: 'nunito', pattern: 'hearts',
		colors: { bg: '#fff5f8', bg2: '#fbe3ec', surface: '#ffffff', text: '#4a2338', muted: '#9a6c84', primary: '#c2477e', onPrimary: '#ffffff', accent: '#f2b5cd' } }),
	d({ id: 'jga', name: 'Junggesellenabschied', category: 'JGA', ornament: '🥂', headingFont: 'pacifico', bodyFont: 'montserrat', pattern: 'confetti',
		colors: { bg: '#1a1026', bg2: '#2b1742', surface: '#26173a', text: '#fbeffd', muted: '#bba3c9', primary: '#ff4fa3', onPrimary: '#1a1026', accent: '#7c3aed' } }),
	// Geburtstag
	d({ id: 'geburtstag-konfetti', name: 'Konfetti', category: 'Geburtstag', ornament: '🎉', headingFont: 'fredoka', bodyFont: 'nunito', pattern: 'confetti',
		colors: { bg: '#fffdf6', bg2: '#fff1cc', surface: '#ffffff', text: '#2a2540', muted: '#736c8f', primary: '#ef476f', onPrimary: '#ffffff', accent: '#ffd166' } }),
	d({ id: 'geburtstag-elegant', name: 'Elegant Schwarz-Gold', category: 'Geburtstag', ornament: '✧', headingFont: 'cinzel', bodyFont: 'montserrat', pattern: 'stars',
		colors: { bg: '#111111', bg2: '#1e1b16', surface: '#1a1814', text: '#f5efe1', muted: '#a59d8b', primary: '#e0b84f', onPrimary: '#111111', accent: '#4a4130' } }),
	d({ id: 'geburtstag-pastell', name: 'Pastell', category: 'Geburtstag', ornament: '🎈', headingFont: 'fredoka', bodyFont: 'nunito', pattern: 'dots',
		colors: { bg: '#f6f4ff', bg2: '#e7f6f2', surface: '#ffffff', text: '#33304d', muted: '#7b7899', primary: '#7d6ee0', onPrimary: '#ffffff', accent: '#9fe2cf' } }),
	d({ id: 'geburtstag-runder', name: 'Runder Geburtstag', category: 'Geburtstag', ornament: '🥳', headingFont: 'playfair', bodyFont: 'montserrat', pattern: 'confetti',
		colors: { bg: '#0f2a2e', bg2: '#14393f', surface: '#123238', text: '#eefaf7', muted: '#9cc2bc', primary: '#ffb347', onPrimary: '#0f2a2e', accent: '#ff6f61' } }),
	d({ id: 'geburtstag-retro', name: 'Retro 80er', category: 'Geburtstag', ornament: '📼', headingFont: 'pacifico', bodyFont: 'montserrat', pattern: 'waves',
		colors: { bg: '#20103a', bg2: '#3a1458', surface: '#2a1546', text: '#fff4fb', muted: '#c9a8dc', primary: '#ff2e88', onPrimary: '#ffffff', accent: '#00e5ff' } }),
	// Kinder
	d({ id: 'kinder-regenbogen', name: 'Regenbogen', category: 'Kindergeburtstag', ornament: '🌈', headingFont: 'fredoka', bodyFont: 'fredoka', pattern: 'confetti',
		colors: { bg: '#fffaf0', bg2: '#e8f7ff', surface: '#ffffff', text: '#2b2d42', muted: '#6c6f8a', primary: '#ff6b6b', onPrimary: '#ffffff', accent: '#4ecdc4' } }),
	d({ id: 'kinder-dschungel', name: 'Dschungel', category: 'Kindergeburtstag', ornament: '🦁', headingFont: 'fredoka', bodyFont: 'nunito', pattern: 'dots',
		colors: { bg: '#f1f8e9', bg2: '#dcedc8', surface: '#ffffff', text: '#263a1d', muted: '#5f7a52', primary: '#43a047', onPrimary: '#ffffff', accent: '#ffca28' } }),
	d({ id: 'kinder-weltraum', name: 'Weltraum', category: 'Kindergeburtstag', ornament: '🚀', headingFont: 'fredoka', bodyFont: 'nunito', pattern: 'stars',
		colors: { bg: '#0b1026', bg2: '#1b2350', surface: '#151c40', text: '#eef1ff', muted: '#a3abd9', primary: '#ffcc33', onPrimary: '#0b1026', accent: '#6c63ff' } }),
	// Familie
	d({ id: 'taufe', name: 'Taufe', category: 'Taufe', ornament: '🕊', headingFont: 'vibes', bodyFont: 'nunito', pattern: 'none',
		colors: { bg: '#f4f8fc', bg2: '#e3edf7', surface: '#ffffff', text: '#2c3e50', muted: '#7a8ca0', primary: '#5b8fc7', onPrimary: '#ffffff', accent: '#c9dcf0' } }),
	d({ id: 'babyparty', name: 'Babyparty', category: 'Babyparty', ornament: '🍼', headingFont: 'fredoka', bodyFont: 'nunito', pattern: 'dots',
		colors: { bg: '#fffaf3', bg2: '#fdeee4', surface: '#ffffff', text: '#4a3f35', muted: '#9b8c7d', primary: '#e8a87c', onPrimary: '#ffffff', accent: '#a8d8c9' } }),
	d({ id: 'jubilaeum', name: 'Jubiläum', category: 'Jubiläum', ornament: '❈', headingFont: 'cinzel', bodyFont: 'playfair', pattern: 'none',
		colors: { bg: '#f7f3ec', bg2: '#ebe2d0', surface: '#fffdf8', text: '#3d2f1e', muted: '#8a7759', primary: '#8c6d2f', onPrimary: '#ffffff', accent: '#c9b27c' } }),
	d({ id: 'abschluss', name: 'Abschluss', category: 'Abschluss', ornament: '🎓', headingFont: 'montserrat', bodyFont: 'montserrat', pattern: 'confetti',
		colors: { bg: '#f5f7fa', bg2: '#e1e7f0', surface: '#ffffff', text: '#1d2b3a', muted: '#66778a', primary: '#1e3a5f', onPrimary: '#ffffff', accent: '#f2b134' } }),
	// Feste & Anlässe
	d({ id: 'firmenfeier', name: 'Firmenfeier', category: 'Firmenfeier', ornament: '◆', headingFont: 'montserrat', bodyFont: 'montserrat', pattern: 'none',
		colors: { bg: '#f4f5f7', bg2: '#e4e7ec', surface: '#ffffff', text: '#1f2933', muted: '#6b7785', primary: '#2563eb', onPrimary: '#ffffff', accent: '#93c5fd' } }),
	d({ id: 'silvester', name: 'Silvester', category: 'Silvester', ornament: '🎆', headingFont: 'cinzel', bodyFont: 'montserrat', pattern: 'stars',
		colors: { bg: '#0d0d1a', bg2: '#1c1636', surface: '#18142c', text: '#fdf8ec', muted: '#aaa3c2', primary: '#f5c542', onPrimary: '#0d0d1a', accent: '#c0c0d8' } }),
	d({ id: 'weihnachten', name: 'Weihnachten', category: 'Weihnachten', ornament: '🎄', headingFont: 'vibes', bodyFont: 'nunito', pattern: 'stars',
		colors: { bg: '#f8f4ee', bg2: '#efe3d3', surface: '#ffffff', text: '#2f2a24', muted: '#857a6c', primary: '#b3261e', onPrimary: '#ffffff', accent: '#2e6b40' } }),
	d({ id: 'halloween', name: 'Halloween', category: 'Halloween', ornament: '🎃', headingFont: 'fredoka', bodyFont: 'nunito', pattern: 'dots',
		colors: { bg: '#15111c', bg2: '#251b30', surface: '#201829', text: '#f6eee6', muted: '#b3a3a0', primary: '#ff7a1a', onPrimary: '#15111c', accent: '#8e44ad' } }),
	d({ id: 'sommerfest', name: 'Sommer- & Gartenparty', category: 'Sommerfest', ornament: '☀', headingFont: 'pacifico', bodyFont: 'nunito', pattern: 'waves',
		colors: { bg: '#fffbea', bg2: '#e6f7f3', surface: '#ffffff', text: '#24343a', muted: '#6a8086', primary: '#ff8c42', onPrimary: '#ffffff', accent: '#2ec4b6' } }),
	d({ id: 'fasching', name: 'Fasching & Karneval', category: 'Fasching', ornament: '🎭', headingFont: 'fredoka', bodyFont: 'nunito', pattern: 'confetti',
		colors: { bg: '#fffaf2', bg2: '#f4ecff', surface: '#ffffff', text: '#2c2340', muted: '#776d8f', primary: '#d7263d', onPrimary: '#ffffff', accent: '#1b998b' } }),
	d({ id: 'oktoberfest', name: 'Oktoberfest', category: 'Oktoberfest', ornament: '🥨', headingFont: 'playfair', bodyFont: 'nunito', pattern: 'none',
		colors: { bg: '#f5f9ff', bg2: '#dceaff', surface: '#ffffff', text: '#1f2d44', muted: '#6a7a93', primary: '#2d6cdf', onPrimary: '#ffffff', accent: '#f3c969' } }),
	// Neutral
	d({ id: 'neutral-hell', name: 'Neutral Hell', category: 'Neutral', ornament: '•', headingFont: 'montserrat', bodyFont: 'nunito', pattern: 'none',
		colors: { bg: '#f7f7f8', bg2: '#ececef', surface: '#ffffff', text: '#1c1c22', muted: '#6e6e7a', primary: '#4f46e5', onPrimary: '#ffffff', accent: '#c7d2fe' } }),
	d({ id: 'neutral-dunkel', name: 'Neutral Dunkel', category: 'Neutral', ornament: '•', headingFont: 'montserrat', bodyFont: 'nunito', pattern: 'none',
		colors: { bg: '#121216', bg2: '#1c1c22', surface: '#1a1a20', text: '#ededf2', muted: '#9b9baa', primary: '#8b8cf8', onPrimary: '#121216', accent: '#33334a' } })
];

const byId = new Map(designs.map((x) => [x.id, x]));
export const DEFAULT_DESIGN = 'neutral-hell';

export function getDesign(id: string | null | undefined): Design {
	return byId.get(id ?? '') ?? byId.get(DEFAULT_DESIGN)!;
}

export function isDesignId(id: string) {
	return byId.has(id);
}

/** Inline-Style-String mit CSS-Variablen für das Design. */
export function designStyle(design: Design): string {
	const c = design.colors;
	return [
		`--bg:${c.bg}`,
		`--bg2:${c.bg2}`,
		`--surface:${c.surface}`,
		`--text:${c.text}`,
		`--muted:${c.muted}`,
		`--primary:${c.primary}`,
		`--on-primary:${c.onPrimary}`,
		`--accent:${c.accent}`,
		`--font-heading:${fonts[design.headingFont]}`,
		`--font-body:${fonts[design.bodyFont]}`
	].join(';');
}
