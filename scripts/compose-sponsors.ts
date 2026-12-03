import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const SPONSORKIT_URL = 'https://sponsors.ryoppippi.com/sponsors.svg';
const dir = join(import.meta.dirname, '..', 'sponsors');

type Theme = 'light' | 'dark';

const palette = {
	light: { tile: '#f6f8fa', border: '#d0d7de', label: '#57606a', accent: '#bf3989' },
	dark: { tile: '#161b22', border: '#30363d', label: '#8b949e', accent: '#db61a2' },
} as const satisfies Record<Theme, Record<string, string>>;

const WIDTH = 960;
const GAP = 12;
const RADIUS = 20;
const PAD = 24;
const LABEL_HEIGHT = 28;
const LOGO_ROW_HEIGHT = 150;
const MAX_LOGO_WIDTH = 300;

// Embedding as data URIs keeps the image self-contained: SVGs loaded through <img> cannot fetch external resources.
const dataUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

function viewBoxSize(svg: string) {
	const m = svg.match(/viewBox="[\d.]+ [\d.]+ ([\d.]+) ([\d.]+)"/);
	if (m == null) {
		throw new Error('SVG has no viewBox');
	}
	return { width: Number(m[1]), height: Number(m[2]) };
}

type Box = { x: number; y: number; width: number; height: number };

function tile(box: Box, theme: Theme) {
	const c = palette[theme];
	return `<rect x="${box.x + 0.5}" y="${box.y + 0.5}" width="${box.width - 1}" height="${box.height - 1}" rx="${RADIUS}" fill="${c.tile}" stroke="${c.border}"/>`;
}

function label(box: Box, text: string, theme: Theme) {
	return `<text x="${box.x + PAD}" y="${box.y + PAD + 10}" class="label" fill="${palette[theme].label}">${text.toUpperCase()}</text>`;
}

function logoTile(box: Box, opts: { label: string; logo: string; href: string }, theme: Theme) {
	const logo = viewBoxSize(opts.logo);
	const areaWidth = Math.min(box.width - PAD * 2, MAX_LOGO_WIDTH);
	const areaHeight = box.height - PAD * 2 - LABEL_HEIGHT;
	const scale = Math.min(areaWidth / logo.width, areaHeight / logo.height);
	const width = logo.width * scale;
	const height = logo.height * scale;
	const x = box.x + (box.width - width) / 2;
	const y = box.y + PAD + LABEL_HEIGHT + (areaHeight - height) / 2;
	return `<a href="${opts.href}" target="_blank">${tile(box, theme)}${label(box, opts.label, theme)}<image x="${x}" y="${y}" width="${width}" height="${height}" href="${dataUri(opts.logo)}"/></a>`;
}

function render(theme: Theme, logos: { coderabbit: string; blacksmith: string }, sponsors: string) {
	const c = palette[theme];
	const columnWidth = (WIDTH - GAP) / 2;

	const sponsorsSize = viewBoxSize(sponsors);
	const sponsorsWidth = Math.min(sponsorsSize.width, WIDTH - PAD * 2);
	const sponsorsHeight = sponsorsSize.height * (sponsorsWidth / sponsorsSize.width);
	const sponsorsBox: Box = {
		x: 0,
		y: LOGO_ROW_HEIGHT + GAP,
		width: WIDTH,
		height: PAD + LABEL_HEIGHT + sponsorsHeight + PAD,
	};
	const height = sponsorsBox.y + sponsorsBox.height;

	const body = [
		logoTile(
			{ x: 0, y: 0, width: columnWidth, height: LOGO_ROW_HEIGHT },
			{ label: 'Major Sponsor', logo: logos.coderabbit, href: 'https://coderabbit.link/ryoppippi' },
			theme,
		),
		logoTile(
			{ x: columnWidth + GAP, y: 0, width: columnWidth, height: LOGO_ROW_HEIGHT },
			{ label: 'Infrastructure Sponsor', logo: logos.blacksmith, href: 'https://blacksmith.sh' },
			theme,
		),
		`<a href="https://github.com/sponsors/ryoppippi" target="_blank">`,
		tile(sponsorsBox, theme),
		label(sponsorsBox, 'GitHub Sponsors', theme),
		`<text x="${WIDTH - PAD}" y="${sponsorsBox.y + PAD + 10}" text-anchor="end" class="label" fill="${c.accent}">♥ GITHUB.COM/SPONSORS/RYOPPIPPI</text>`,
		`<image x="${(WIDTH - sponsorsWidth) / 2}" y="${sponsorsBox.y + PAD + LABEL_HEIGHT}" width="${sponsorsWidth}" height="${sponsorsHeight}" href="${dataUri(sponsors)}"/>`,
		`</a>`,
	].join('\n');

	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}" width="${WIDTH}" height="${height}">
<style>.label{font:600 13px -apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;letter-spacing:.08em}</style>
${body}
</svg>
`;
}

const res = await fetch(SPONSORKIT_URL);
if (!res.ok) {
	throw new Error(`Failed to fetch ${SPONSORKIT_URL}: ${res.status}`);
}
const sponsors = await res.text();

for (const theme of ['light', 'dark'] as const) {
	const suffix = theme === 'dark' ? '-dark' : '';
	const logos = {
		coderabbit: await readFile(join(dir, `coderabbit-logo${suffix}.svg`), 'utf8'),
		blacksmith: await readFile(join(dir, `blacksmith-logo${suffix}.svg`), 'utf8'),
	};
	const name = theme === 'dark' ? 'sponsors.dark.svg' : 'sponsors.svg';
	await writeFile(join(dir, name), render(theme, logos, sponsors));
}
