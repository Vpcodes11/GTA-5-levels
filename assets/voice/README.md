# Voice lines

Drop recorded lines here and list them in `lines.json`, keyed by the speaker's name and the exact line text
as it appears in the game (`js/missions.js`, `js/activities.js`):

```json
{
  "Dee|The garage was a setup. At the bank the cops showed up in under a minute.": "dee-act2-01.mp3",
  "Officer Hale|You’re late, Rico.": "hale-act2-01.mp3"
}
```

A line with a recording plays it; any other line is read by the browser's speech voices, one voice per
character. Press V in the game to turn voices off and keep the subtitles only.
