# Reel Guru Studio

Reel ki audio ko ek animated 9:16 (1080×1920) storytelling video mein badalta hai. Isme ek original sage character hai jo banyan tree ke neeche apne shishyon se baat karta hai. Video mein animated subtitles bhi burn-in hote hain. Saara heavy kaam browser mein hota hai, isliye koi API cost nahi hai.

## Kaise use karein
1. **Step 1:** Instagram Reel ka link paste karein, ya reel ki MP4 / MP3 file upload karein. Audio 256 kbps MP3 ban kar Media Tray mein save ho jaata hai.
2. **Step 2:** "Transcribe + scenes banao" dabayein. Model aur language chunein (Hindi ke liye "Better Hindi"). Galat shabd subtitle box mein theek karein. Har scene ka type, camera aur transition badal sakte hain, aur live preview dekh sakte hain.
3. **Step 3:** "Render MP4" dabayein, phir "Download Final Video (MP4)" se save karein.

## Netlify par deploy
1. Is `reel-guru-studio` folder ko ek GitHub repo mein push karein.
2. Netlify par jaayein: **Add new site → Import an existing project** → apna repo chunein.
3. Netlify Next.js ko khud pehchaan leta hai. Build settings `netlify.toml` mein pehle se hain (`npm run build`, Node 22). **Deploy** dabayein.
4. Optional: agar aapke paas Cobalt instance ka URL hai to Site settings → Environment variables mein `COBALT_API_URL` (aur zarurat ho to `COBALT_API_KEY`) daalein. Isse Instagram link wala hissa zyada reliable chalega.

Local chalane ke liye:
```
npm install
npm run dev
```
Phir http://localhost:3000 kholein.

## Jaankari / limits
- **Instagram link:** Instagram servers ko aksar block karta hai, isliye link wala tareeka har baar nahi chalega. Upload hamesha chalta hai.
- **Transcription:** Browser mein Whisper chalta hai. Pehli baar model download hota hai (~80–250 MB), uske baad browser use cache kar leta hai.
- **Rendering:** WebCodecs se hota hai. Laptop/PC par Chrome ya Edge sabse achha hai. 38 second ki video ~45 second mein render hoti hai. Mobile par slow ho sakta hai.
- **Storage:** Files browser ke IndexedDB mein rehti hain. Storage full hone par file apne aap download ho jaati hai.
