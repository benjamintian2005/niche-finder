import { ImageResponse } from 'next/og';

export const alt = 'Niche Finder: ask which faceless YouTube niches are growing';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '0 96px',
          background: '#ffffff',
          color: '#171717',
        }}
      >
        <div style={{ fontSize: 88 }}>Niche Finder</div>
        <div style={{ fontSize: 40, lineHeight: 1.4, marginTop: 24, color: '#71717a' }}>
          Ask which faceless YouTube niches are growing. Answers use view counts collected on a schedule.
        </div>
      </div>
    ),
    size,
  );
}
