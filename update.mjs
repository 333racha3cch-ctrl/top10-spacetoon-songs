import {readFileSync,writeFileSync} from 'fs';
const songs=JSON.parse(readFileSync('songs.json','utf8'));
const res=await fetch('https://www.googleapis.com/youtube/v3/videos?part=statistics&id='+Object.values(songs).join(',')+'&key='+process.env.YT_KEY);
if(!res.ok) throw new Error('YouTube API '+res.status+' '+await res.text());
const {items}=await res.json();
const byId=Object.fromEntries(items.map(i=>[i.id,Number(i.statistics.viewCount)]));
const views={};
for(const [name,id] of Object.entries(songs)){
  if(byId[id]!==undefined) views[name]=byId[id]; else console.warn('فيديو غير متوفر: '+name);
}
if(Object.keys(views).length<10) throw new Error('أقل من 10 فيديوهات');
writeFileSync('views.json',JSON.stringify({updated:new Date().toISOString().slice(0,10),views},null,1));
