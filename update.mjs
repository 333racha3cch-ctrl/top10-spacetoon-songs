import {readFileSync,writeFileSync} from 'fs';
const songs=JSON.parse(readFileSync('songs.json','utf8'));
let old={};try{old=JSON.parse(readFileSync('views.json','utf8'))}catch{}
const yt=async(path,params)=>{
  const res=await fetch(`https://www.googleapis.com/youtube/v3/${path}?`+new URLSearchParams({...params,key:process.env.YT_KEY}));
  if(!res.ok) throw new Error('YouTube API '+res.status+' '+await res.text());
  return res.json();
};
const videos=async(ids,part)=>{
  const out=[];
  for(let i=0;i<ids.length;i+=50) out.push(...(await yt('videos',{part,id:ids.slice(i,i+50).join(',')})).items);
  return out;
};

// الشارات الأساسية من songs.json
const base=await videos(Object.values(songs),'snippet,statistics');
const byId=Object.fromEntries(base.map(i=>[i.id,i]));
const views={};
for(const [name,id] of Object.entries(songs)){
  if(byId[id]) views[name]=Number(byId[id].statistics.viewCount); else console.warn('فيديو غير متوفر: '+name);
}

// اكتشاف بقية شارات البداية من قناة سبيستون الرسمية (لو فشل نكتفي بالأساسية)
const norm=s=>s.toLowerCase().replace(/[\u064B-\u065F\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[^\p{L}\p{N}]/gu,'').replace(/^ال/,'');
const clean=t=>t.replace(/[\u200e\u200f]/g,'')
  .replace(/(شارة|أغنية|اغنية)\s*(ال)?(بداية|مقدمة)/g,'|')
  .split(/[|\-–—:\[\]()【】«»"]+/)
  .map(p=>p.replace(/(قناة\s*)?(سبيس\s?تون|سبيستون)|spacetoon|مسلسل|كرتون|أنمي|انمي|\bHD\b|#\S+/gi,'').replace(/\s+/g,' ').trim())
  .find(p=>/[\u0621-\u064A]{2}/.test(p));
let channel='',titles={};
try{
  const count={};
  for(const i of base) count[i.snippet.channelId]=(count[i.snippet.channelId]||0)+1;
  const official=base.find(i=>/spacetoon|سبيستون/i.test(i.snippet.channelTitle));
  const channelId=official?official.snippet.channelId:Object.keys(count).sort((a,b)=>count[b]-count[a])[0];
  const ch=(await yt('channels',{part:'snippet,contentDetails',id:channelId})).items[0];
  channel=ch.snippet.title;
  if(!/spacetoon|سبيستون/i.test(channel)) throw new Error('القناة ليست سبيستون: '+channel);
  const found=[];let pageToken='';
  for(let n=0;n<300;n++){
    const page=await yt('playlistItems',{part:'snippet',playlistId:ch.contentDetails.relatedPlaylists.uploads,maxResults:50,pageToken});
    for(const {snippet:s} of page.items)
      if(/(شارة|أغنية|اغنية)\s*(ال)?بداية/.test(s.title)&&!/ساعة|جميع|كل شارات|تجميع|مجموعة|كاريوكي|بدون موسيقى|ميكس|أفضل|شارات/.test(s.title))
        found.push(s.resourceId.videoId);
    pageToken=page.nextPageToken||'';
    if(!pageToken) break;
  }
  const known=new Map(Object.keys(views).map(n=>[norm(n),n]));
  const ids=new Set(Object.values(songs));
  for(const v of await videos(found.filter(id=>!ids.has(id)),'snippet,statistics')){
    const name=clean(v.snippet.title);
    if(!name) continue;
    const key=norm(name),n=Number(v.statistics.viewCount||0),have=known.get(key);
    if(have) views[have]=Math.max(views[have],n);
    else{known.set(key,name);views[name]=n}
    titles[have||name]=v.snippet.title;
  }
}catch(e){console.warn('تعذر اكتشاف الشارات: '+e.message)}
if(Object.keys(views).length<10) throw new Error('أقل من 10 فيديوهات');
const top=Object.fromEntries(Object.entries(views).sort((a,b)=>b[1]-a[1]).slice(0,70));

// أسماء أعلى أنميات MAL (خيارات تخمين فقط)
let mal=old.mal||[];
try{
  const list=[];
  for(let page=1;page<=4;page++){
    const res=await fetch('https://api.jikan.moe/v4/top/anime?page='+page);
    if(!res.ok) throw new Error('Jikan '+res.status);
    list.push(...(await res.json()).data.map(a=>a.title_english||a.title));
    await new Promise(r=>setTimeout(r,1200));
  }
  mal=list;
}catch(e){console.warn('تعذر جلب MAL: '+e.message)}

writeFileSync('views.json',JSON.stringify({updated:new Date().toISOString().slice(0,10),channel,views:top,mal,titles:Object.fromEntries(Object.entries(titles).filter(([n])=>n in top))},null,1));
