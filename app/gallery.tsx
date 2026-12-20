"use client";
import {useEffect,useRef,useState} from "react";
import type {WorkItem} from "../lib/seed";
import {parseInstagram} from "../lib/instagram";
function WorkCard({entry}:{entry:WorkItem}){
 const [visible,setVisible]=useState(false);const [interact,setInteract]=useState(false);const ref=useRef<HTMLElement>(null);
 useEffect(()=>{const el=ref.current;if(!el)return;const observer=new IntersectionObserver(([record])=>{if(record.isIntersecting){setVisible(true);observer.disconnect()}},{rootMargin:"100px"});observer.observe(el);return ()=>observer.disconnect()},[]);
 const link=parseInstagram(entry.url);if(!link)return null;
 const type=entry.kind==="reel"?"Reel":"Post";
 return <article ref={ref} className={"ig-card "+(entry.kind==="reel"?"is-reel":"is-post")}><div className="ig-bar"><span>{type}</span><span aria-hidden="true">♡ ✧</span>{interact&&<button className="swipe-mode" onClick={()=>setInteract(false)}>Swipe mode</button>}</div><div className="ig-frame-wrap">{visible?<iframe title={"Instagram "+type+" by Arpita"} src={link.url+"embed/"} loading="lazy" allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:<div className="ig-placeholder">Instagram {type}</div>}{visible&&!interact&&<button className="ig-touch-cover" onClick={()=>setInteract(true)} aria-label={"Interact with Instagram "+type}><span>Tap to interact</span></button>}</div><a className="ig-original" href={link.url} target="_blank" rel="noopener noreferrer">View {type.toLowerCase()} on Instagram ↗</a></article>
}
export default function Gallery({items,handle}:{items:WorkItem[];handle:string}){
 const [filter,setFilter]=useState<"reel"|"post"|"all">("reel");const rail=useRef<HTMLDivElement>(null);const [edges,setEdges]=useState({start:true,end:false});
 const filtered=items.filter(i=>filter==="all"||filter===i.kind);
 function measure(){const el=rail.current;if(el)setEdges({start:el.scrollLeft<3,end:el.scrollLeft+el.clientWidth>=el.scrollWidth-3})}
 useEffect(()=>{const el=rail.current;if(!el)return;el.scrollLeft=0;const timer=requestAnimationFrame(measure);const observer=new ResizeObserver(measure);observer.observe(el);return()=>{cancelAnimationFrame(timer);observer.disconnect()}},[filter,items.length]);
 function move(direction:number){const el=rail.current;const card=el?.querySelector<HTMLElement>(".ig-card");if(el&&card)el.scrollBy({left:direction*(card.offsetWidth+22),behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"})}
 return <section className="section" id="work"><div className="heading"><h2>My work</h2><p>From my camera roll ✧</p></div><div className="gallery-toolbar"><div className="filters" aria-label="Filter Instagram work">{(["reel","post","all"] as const).map(f=><button key={f} className="filter" aria-pressed={f===filter} onClick={()=>setFilter(f)}>{f==="reel"?"Reels":f==="post"?"Posts":"All"} ({items.filter(i=>f==="all"||i.kind===f).length})</button>)}</div><a className="profile-link" href={"https://www.instagram.com/"+encodeURIComponent(handle)+"/"} target="_blank" rel="noreferrer">@{handle}</a></div><div className="swipe-tools"><div><button type="button" aria-label="Previous work" disabled={edges.start} onClick={()=>move(-1)}>←</button><button type="button" aria-label="Next work" disabled={edges.end} onClick={()=>move(1)}>→</button></div></div><div ref={rail} className="ig-grid swipe-rail" onScroll={measure} tabIndex={0} aria-label="Swipeable Instagram work">{filtered.map(entry=><WorkCard key={entry.id} entry={entry}/>)}{!filtered.length&&<p>No work to show yet.</p>}</div></section>
}
