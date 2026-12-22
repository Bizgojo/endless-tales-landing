// ORGANIC-CLIPS-001: the text Marc pastes with each post, and his checklist.
// node clips/tools/posts.mjs > clips/posts.md
import { readFileSync } from 'node:fs';
import { postLinks } from './links.mjs';
const root = new URL('../../', import.meta.url);
const conf = JSON.parse(readFileSync(new URL('clips/clips.json', root), 'utf8'));
const series = JSON.parse(readFileSync(new URL('data/series.json', root), 'utf8')).series;
const NAME = { tiktok: 'TikTok', instagram: 'Instagram Reels', youtube: 'YouTube Shorts' };
const links = postLinks();
const out = ['# Posts: Episode 1 openings (ORGANIC-CLIPS-001)', '',
  'Marc posts these himself. Nothing is posted until (1) coins are live (MET: live since Dec 21, first real sale Dec 22), (2) the music question is settled (these are version B, voice only, which Marc says may be posted), and (3) Marc gives the word. Style locked Dec 18, 2026 (M3 approved).', '',
  '**The /p/ links work only once the website is live** (PR #4 and this clips PR merged into main, on Marc\'s word only). Test one on your phone before the first post.', '',
  '**Every post, every platform:** turn on the platform\'s AI-generated content label (Marc, Dec 18, 2026). The voices are AI voices.', '',
  '**Bio links** (one per platform):', ''];
for (const l of links.filter((x) => !x.go)) out.push(`- ${NAME[l.platform]}: www.endless-tales.com/p/${l.id}`);
out.push('');
for (const c of conf.clips) {
  const s = series.find((x) => x.go === c.go);
  out.push(`## ${c.series} — Episode 1, "${c.episode_title}"`, '');
  for (const l of links.filter((x) => x.go === c.go)) {
    out.push(`### ${NAME[l.platform]} — video \`${l.id}.mp4\``, '', '```',
      `${c.hook}`, '',
      `Episode 1 of ${c.series}, a ${s.genre.toLowerCase()} audio drama by ${s.author}. Episodes 1 and 2 are free, no card needed.`,
      `Keep listening: link in bio (www.endless-tales.com/p/${l.id})`, '',
      `#audiodrama #${s.genre.toLowerCase()} #audiostory`, '```', '',
      `- Link the end card shows: www.endless-tales.com/p/${l.id}`,
      `- It opens: ${l.link}`, '- AI label: ON', '');
  }
}
console.log(out.join('\n'));
