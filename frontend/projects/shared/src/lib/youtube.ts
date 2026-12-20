export interface YoutubeVideo {
  id: string;
  /** Los Shorts se ven en vertical. */
  vertical: boolean;
}

const LINK =
  /^(?:https?:\/\/)?(?:(?:www\.|m\.)?youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|(shorts\/)|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?:[?&#/]\S*)?$/;

/** Las mismas formas que acepta la API (`YoutubeLink`). `null` si no es el enlace de un video. */
export function youtubeVideo(link: string | null | undefined): YoutubeVideo | null {
  const match = LINK.exec(link?.trim() ?? '');
  return match && { id: match[2], vertical: !!match[1] };
}
