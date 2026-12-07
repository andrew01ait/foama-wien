import './install.mjs?v=0.18.14';


async function showReleaseNotes(){
 const response=await fetch('./update.json',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000)});
 if(!response.ok)return;
 const {version,wearVersion,releaseNotes}=await response.json();
 if(!/^\d+\.\d+\.\d+$/.test(version))return;
 const versions=document.querySelector('[data-welcome-versions]');
 versions.textContent='PWA '+version+(/^\d+\.\d+\.\d+$/.test(wearVersion)?' · Wear OS '+wearVersion:'');
 const notes=Array.isArray(releaseNotes)?releaseNotes.filter(note=>typeof note==='string'&&note.trim()).slice(0,3):[];
 if(!notes.length)return;
 const changes=document.querySelector('[data-welcome-changes]');
 changes.querySelector('[data-welcome-release]').textContent=version;
 const list=changes.querySelector('ul');
 for(const note of notes){const item=document.createElement('li');item.textContent=note;list.append(item);}
 changes.hidden=false;
}
void showReleaseNotes().catch(()=>{});

// Installation uses the existing PWA identity and starts the departure monitor.
// This welcome page does not start location, monitor, route or push requests.
if('serviceWorker' in navigator&&location.protocol==='https:'){
 navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
