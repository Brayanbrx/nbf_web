import { youtubeVideo } from './youtube';

describe('Enlace de YouTube', () => {
  it.each([
    'https://www.youtube.com/watch?v=aB3_-xYz901',
    ' https://youtu.be/aB3_-xYz901?si=rastreo&t=30 ',
    'youtube.com/watch?v=aB3_-xYz901&list=PL1',
    'https://m.youtube.com/watch?app=desktop&v=aB3_-xYz901',
    'https://www.youtube.com/live/aB3_-xYz901',
  ])('reconoce %s', (link) => {
    expect(youtubeVideo(link)).toEqual({ id: 'aB3_-xYz901', vertical: false });
  });

  it('distingue los Shorts, que son verticales', () => {
    expect(youtubeVideo('https://www.youtube.com/shorts/aB3_-xYz901?feature=share')).toEqual({
      id: 'aB3_-xYz901',
      vertical: true,
    });
  });

  it.each([
    null,
    '',
    'https://vimeo.com/123456789',
    'https://www.youtube.com/@micanal',
    'https://www.youtube.com/playlist?list=PL1',
    'https://youtube.com.evil.com/watch?v=aB3_-xYz901',
    'https://www.youtube.com/watch?v=aB3_-xYz9012',
  ])('rechaza %s', (link) => {
    expect(youtubeVideo(link)).toBeNull();
  });
});
