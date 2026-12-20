"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {createClient} from "@supabase/supabase-js";
import {profileSeed,insightSeed,type Entry,type Profile,type Insight} from "../../lib/seed";
import {parseInstagram} from "../../lib/instagram";
import WorkList, {isWork, thumbnailBucket, type AdminEntry} from "./work-list";
const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const empty=(kind:Entry["kind"]):AdminEntry=>({id:"",kind,title:"",url:"",description:"",status:"draft",position:0,thumbnailPath:null});
const imageExtensions = {"image/jpeg":"jpg", "image/png":"png", "image/webp":"webp"};
const imageTypes = Object.keys(imageExtensions).join(",");
type Editor = AdminEntry & { isNew: boolean };
type EntryRow = Entry & { portfolio_work_metadata: { title: string; thumbnail_path: string | null } | null };
const profileLabels:Record<keyof Profile,string>={name:"Creator name",tagline:"Hero tagline",bio:"About me",bio2:"About me (second paragraph)",email:"Collaboration email",handle:"Instagram handle (without @)",cover:"Cover photo URL",outfit:"Outfit photo URL"};
const insightLabels:Record<keyof Insight,string>={period:"Reporting period",asOf:"Snapshot date",views:"Total views",viewers:"Viewers",nonFollowers:"Non-follower views",followers:"Follower views",viewsGrowth:"Views growth %",viewersGrowth:"Viewer growth %",nonFollowersGrowth:"Non-follower growth %",followersGrowth:"Follower growth %",comparison:"Comparison date",posts:"Post views (approx.)",stories:"Story views (approx.)",reels:"Reel views (approx.)",male:"Male %",female:"Female %",age18:"Age 18–24 %",age25:"Age 25–34 %",age35:"Age 35–44 %",city1:"City 1",city2:"City 2",city3:"City 3",city1pct:"City 1 %",city2pct:"City 2 %",city3pct:"City 3 %"};
type Tab="work"|"insights"|"profile"|"brands"|"testimonials";
export default function Admin(){
 const db=useMemo(()=>url&&key?createClient(url,key):null,[]);
 const [ready,setReady]=useState(false),[allowed,setAllowed]=useState(false),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const [tab,setTab]=useState<Tab>("work"),[items,setItems]=useState<AdminEntry[]>([]),[profile,setProfile]=useState<Profile>(profileSeed),[insights,setInsights]=useState<Insight>(insightSeed),[editing,setEditing]=useState<Editor|null>(null);
 const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
 const [removeThumbnail, setRemoveThumbnail] = useState(false);
 const actionPending = useRef(false);

 async function readEntries() {
   if (!db) return [];
   const entries: AdminEntry[] = [];
   const pageSize = 200;
   for (let offset = 0; ; offset += pageSize) {
     const { data, error } = await db.from("portfolio_entries")
       .select("id,kind,title,url,description,position,status,portfolio_work_metadata(title,thumbnail_path)")
       .order("position").order("id").range(offset, offset + pageSize - 1)
       .overrideTypes<EntryRow[], { merge: false }>();
     if (error?.code === "PGRST200") {
       throw new Error("Apply the My Work Supabase migration to open the studio.");
     }
     if (error) throw new Error(error.message);
     entries.push(...data.map(({ portfolio_work_metadata: metadata, ...entry }) => ({
       ...entry,
       title: isWork(entry) ? metadata?.title ?? "" : entry.title,
       thumbnailPath: metadata?.thumbnail_path ?? null,
     })));
     if (data.length < pageSize) return entries;
   }
 }

 async function refresh() {
   if (!db) return;
   const [settings, entries] = await Promise.all([
     db.from("portfolio_settings").select("profile,insights").eq("id",1).single(),
     readEntries(),
   ]);
   if (settings.error) throw new Error(settings.error.message);
   setProfile(settings.data.profile);
   setInsights(settings.data.insights);
   setItems(entries);
 }
 async function check(){if(!db){setReady(true);return}try{const {data:{user}}=await db.auth.getUser();if(!user){setAllowed(false);return}const {data,error}=await db.rpc("is_portfolio_admin");if(error||!data){setAllowed(false);await db.auth.signOut();setError("This account does not have portfolio editing access.");return}await refresh();setAllowed(true)}catch(e){setError(String(e))}finally{setReady(true)}}
 useEffect(()=>{void check(); /* auth verified again on every database operation by RLS */},[db]);
 async function action(fn:()=>Promise<void>,success?:string){if(actionPending.current)return;actionPending.current=true;setBusy(true);setError("");setNotice("");try{await fn();if(success)setNotice(success)}catch(e){setError(e instanceof Error?e.message:typeof e==="object"&&e!==null&&"message" in e?String(e.message):String(e))}finally{actionPending.current=false;setBusy(false)}}

 function openEditor(entry: AdminEntry | null, isNew = false) {
   setThumbnailFile(null);
   setRemoveThumbnail(false);
   setEditing(entry && { ...entry, isNew });
 }

 function addEntry() {
   const entry = empty(tab === "work" ? "reel" : tab === "brands" ? "brand" : "testimonial");
   if (isWork(entry)) entry.id = crypto.randomUUID();
   else entry.position = Math.max(-1, ...items.map((item) => item.position)) + 1;
   openEditor(entry, true);
 }

 function imageExtension(file: File) {
   if (!Object.hasOwn(imageExtensions, file.type) || file.size === 0 || file.size > 5 * 1024 * 1024) {
     throw new Error("Choose a JPG, PNG or WebP image up to 5 MB.");
   }
   return imageExtensions[file.type as keyof typeof imageExtensions];
 }

 async function deleteThumbnail(path: string | null) {
   if (!db || !path) return;
   const { error } = await db.storage.from(thumbnailBucket).remove([path]);
   if (error) throw new Error("Your changes were saved. The old thumbnail could not be removed from Storage.");
 }

 async function saveEntry() {
   if (!editing || !db) return;
   let previousThumbnail: string | null = null;
   if (isWork(editing)) {
     const instagram = parseInstagram(editing.url);
     if (!instagram) throw new Error("Paste a valid public Instagram post or reel URL.");
     const bucket = db.storage.from(thumbnailBucket);
     let uploadedPath: string | null = null;
     if (thumbnailFile) {
       const path = `${editing.id}/${crypto.randomUUID()}.${imageExtension(thumbnailFile)}`;
       const { error } = await bucket.upload(path, thumbnailFile, { contentType: thumbnailFile.type });
       if (error) throw error;
       uploadedPath = path;
     }

     const { data, error } = await db.rpc("save_portfolio_work", {
       p_id: editing.id,
       p_is_new: editing.isNew,
       p_kind: instagram.kind,
       p_url: instagram.url,
       p_status: editing.status,
       p_title: editing.title.trim(),
       p_replace_thumbnail: uploadedPath !== null || removeThumbnail,
       p_thumbnail_path: uploadedPath,
     });
     if (error) {
       // A PostgreSQL error confirms rollback. A network error leaves the outcome unknown.
       if (uploadedPath && /^[0-9A-Z]{5}$/.test(error.code)) {
         await bucket.remove([uploadedPath]).catch(() => undefined);
       }
       throw error;
     }
     previousThumbnail = typeof data === "string" ? data : null;
   } else {
     const { id, kind, title, url, description, position, status, isNew } = editing;
     if (!title.trim() || !description.trim()) throw new Error("Please enter a name and description.");
     if (!Number.isInteger(position) || position < 0) throw new Error("Order must be a non-negative whole number.");
     const payload = { kind, title, url, description, position, status };
     const { error } = isNew
       ? await db.from("portfolio_entries").insert(payload)
       : await db.from("portfolio_entries").update(payload).eq("id", id).select("id").single();
     if (error) throw error;
   }
   openEditor(null);
   await refresh();
   await deleteThumbnail(previousThumbnail);
 }

 async function deleteEntry(entry: AdminEntry) {
   if (!db) return;
   let previousThumbnail: string | null = null;
   if (isWork(entry)) {
     const { data, error } = await db.rpc("delete_portfolio_work", { p_id: entry.id });
     if (error) throw error;
     previousThumbnail = typeof data === "string" ? data : null;
   } else {
     const { error } = await db.from("portfolio_entries").delete().eq("id", entry.id).select("id").single();
     if (error) throw error;
   }
   openEditor(null);
   await refresh();
   await deleteThumbnail(previousThumbnail);
 }

 async function reorderWork(from: number, to: number) {
   if (!db || from === to) return;
   const work = items.filter(isWork);
   if (!work[from] || !work[to]) return;
   const previous = work.map((entry) => entry.id);
   const ordered = work.slice();
   const [entry] = ordered.splice(from, 1);
   ordered.splice(to, 0, entry);
   const { error } = await db.rpc("reorder_portfolio_work", {
     p_previous: previous,
     p_order: ordered.map((item) => item.id),
   });
   if (error) {
     // Refresh after a concurrent reorder or an uncertain network outcome.
     await readEntries().then(setItems).catch(() => undefined);
     throw error;
   }
   setItems((current) => [
     ...ordered.map((item, position) => ({ ...item, position })),
     ...current.filter((item) => !isWork(item)),
   ]);
 }
 async function saveSettings(type:"profile"|"insights"){if(!db)return;if(type==="profile"){if(!profile.name.trim()||!/^\S+@\S+\.\S+$/.test(profile.email)||!/^\w[\w.]*$/.test(profile.handle))throw new Error("Check the name, email and Instagram handle.");for(const photo of [profile.cover,profile.outfit]){if(!/^\/assets\/[\w.-]+$/.test(photo)&&!/^https:\/\//.test(photo))throw new Error("Photo URLs must use HTTPS or a bundled asset path.")}}else{const percents=[insights.male,insights.female,insights.age18,insights.age25,insights.age35,insights.city1pct,insights.city2pct,insights.city3pct];if(percents.some(n=>!Number.isFinite(n)||n<0||n>100)||Math.abs(insights.male+insights.female-100)>.2)throw new Error("Percentages must be between 0 and 100; male and female should sum to 100.");if(insights.age18+insights.age25+insights.age35>100.1||insights.city1pct+insights.city2pct+insights.city3pct>100.1)throw new Error("Top age or city values cannot add up to over 100%.");for(const n of [insights.views,insights.viewers,insights.nonFollowers,insights.followers,insights.posts,insights.stories,insights.reels])if(!Number.isSafeInteger(n)||n<0)throw new Error("View counts must be non-negative whole numbers.");if(insights.nonFollowers>insights.views||insights.followers>insights.views)throw new Error("Follower and non-follower views cannot exceed total views.");if(!insights.period.trim()||!insights.asOf.trim())throw new Error("Enter the performance period and snapshot date.")}
 const {error}=await db.from("portfolio_settings").update({[type]:type==="profile"?profile:insights}).eq("id",1).select("id").single();if(error)throw error}
 async function uploadPhoto(field:"cover"|"outfit",file:File){if(!db)return;if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024)throw new Error("Choose a JPG, PNG or WebP photo up to 5 MB.");const path=crypto.randomUUID()+"."+({"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[file.type]);const {error}=await db.storage.from("portfolio-photos").upload(path,file,{contentType:file.type});if(error)throw error;const {data}=db.storage.from("portfolio-photos").getPublicUrl(path);setProfile(old=>({...old,[field]:data.publicUrl}))}
 const list=items.filter(e=>tab==="work"?isWork(e):tab==="brands"?e.kind==="brand":e.kind==="testimonial");
 function entryActions(entry: AdminEntry) {
   return (
     <div className="admin-actions">
       <button type="button" disabled={busy} onClick={() => openEditor(entry)}>Edit</button>
       <button type="button" disabled={busy} onClick={() => action(async () => {
         if (!db) return;
         const status = entry.status === "published" ? "archived" : "published";
         const { error } = await db.from("portfolio_entries").update({ status }).eq("id", entry.id).select("id").single();
         if (error) throw error;
         await refresh();
       }, "Visibility updated.")}>{entry.status === "published" ? "Hide" : "Publish"}</button>
       <button type="button" disabled={busy} onClick={() => {
         if (window.confirm("Permanently delete this entry?")) void action(() => deleteEntry(entry), "Entry deleted.");
       }}>Delete</button>
     </div>
   );
 }

 return <main className="admin-shell"><header className="admin-header"><div><span className="admin-kicker">ARPITA ☆</span><h1>Portfolio studio</h1></div><a href="/" target="_blank" rel="noreferrer" className="admin-link">View portfolio ↗</a>{allowed&&<button disabled={busy} onClick={()=>action(async()=>{await db!.auth.signOut();setAllowed(false);setItems([]);openEditor(null)})}>Sign out</button>}</header>
 {error&&<p className="admin-error" role="alert">{error}</p>}{notice&&<p className="admin-notice" role="status">{notice}</p>}
 {!db?<section className="admin-panel"><h2>Connect Supabase first</h2><p>The portfolio preview works without a database. Configure the two environment variables and run the setup SQL to enable secure editing.</p></section>:!ready?<p>Checking access…</p>:!allowed?<form className="admin-panel login-panel" onSubmit={e=>{e.preventDefault();void action(async()=>{const {error}=await db.auth.signInWithPassword({email,password});if(error)throw error;setPassword("");await check()})}}><h2>Creator login</h2><label>Email<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="admin-primary" disabled={busy}>Sign in</button></form>:<>
 <nav className="admin-tabs" aria-label="Admin sections">{([["work","My work"],["insights","Insights"],["profile","Profile"],["brands","Brands"],["testimonials","Testimonials"]] as [Tab,string][]).map(([value,label])=><button key={value} disabled={busy} aria-pressed={tab===value} onClick={()=>{setTab(value);openEditor(null);setNotice("");setError("")}}>{label}</button>)}</nav>
 {(tab === "work" || tab === "brands" || tab === "testimonials") && (
   <section className="admin-panel">
     <div className="admin-section-head">
       <h2>{tab === "work" ? "Manage work" : tab === "brands" ? "Brands" : "Testimonials"}</h2>
       <button className="admin-primary" disabled={busy} onClick={addEntry}>+ Add {tab === "work" ? "Instagram link" : tab === "brands" ? "brand" : "testimonial"}</button>
     </div>
     {editing && (
       <form key={editing.id} className="admin-editor" onSubmit={(event) => {
         event.preventDefault();
         void action(saveEntry, "Entry saved.");
       }}>
         <h3>{editing.isNew ? "New entry" : "Edit entry"}</h3>
         {tab === "work" ? (
           <>
             <label>Instagram post or reel URL
               <input required type="url" disabled={busy} value={editing.url} onChange={(event) => setEditing({ ...editing, url: event.target.value })} />
             </label>
             <label>Admin title (optional)
               <input disabled={busy} value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} />
             </label>
             <label>Admin thumbnail or screenshot (optional)
               <input type="file" accept={imageTypes} disabled={busy} onChange={(event) => {
                 setThumbnailFile(event.target.files?.[0] ?? null);
                 setRemoveThumbnail(false);
               }} />
               <small>JPG, PNG or WebP up to 5 MB.</small>
             </label>
             {editing.thumbnailPath && !thumbnailFile && (
               <label className="admin-remove-thumbnail">
                 <input type="checkbox" disabled={busy} checked={removeThumbnail} onChange={(event) => setRemoveThumbnail(event.target.checked)} />
                 Remove current thumbnail
               </label>
             )}
           </>
         ) : (
           <>
             <label>{tab === "brands" ? "Brand name" : "Name / brand"}
               <input required value={editing.title} onChange={(event) => setEditing({ ...editing, title: event.target.value })} />
             </label>
             <label>{tab === "brands" ? "Collaboration description" : "Testimonial quote"}
               <textarea required value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} />
             </label>
           </>
         )}
         <div className="admin-fields">
           <label>Visibility
             <select value={editing.status} disabled={busy} onChange={(event) => setEditing({ ...editing, status: event.target.value as Entry["status"] })}>
               <option value="draft">Draft</option>
               <option value="published">Published</option>
               <option value="archived">Archived</option>
             </select>
           </label>
           {tab !== "work" && (
             <label>Display order (lowest first)
               <input type="number" min="0" step="1" required value={editing.position} onChange={(event) => setEditing({ ...editing, position: Number(event.target.value) })} />
             </label>
           )}
         </div>
         <div className="admin-actions">
           <button className="admin-primary" disabled={busy}>Save entry</button>
           <button type="button" disabled={busy} onClick={() => openEditor(null)}>Cancel</button>
         </div>
       </form>
     )}
     {list.length === 0 ? <p>No entries yet. Add your first one whenever you're ready.</p> : tab === "work" ? (
       <WorkList db={db} entries={list} busy={busy} actions={entryActions} move={(from, to) => {
         if (from !== to) void action(() => reorderWork(from, to), "Display order saved.");
       }} />
     ) : (
       <div className="admin-list">
         {list.map((entry) => (
           <article className="admin-item" key={entry.id}>
             <div>
               <strong>{entry.title || entry.kind.toUpperCase() + " · " + entry.url.split("/").filter(Boolean).at(-1)}</strong>
               <small>{entry.status} · order {entry.position}</small>
               {entry.url && <a href={entry.url} target="_blank" rel="noreferrer">Open Instagram ↗</a>}
             </div>
             {entryActions(entry)}
           </article>
         ))}
       </div>
     )}
   </section>
 )}
 {tab==="profile"&&<form className="admin-panel" onSubmit={e=>{e.preventDefault();void action(()=>saveSettings("profile"),"Profile updated.")}}><h2>Profile and contact</h2><div className="admin-fields">{(Object.keys(profileLabels) as (keyof Profile)[]).map(k=><label key={k}>{profileLabels[k]}{k==="bio"||k==="bio2"||k==="tagline"?<textarea required value={profile[k]} onChange={e=>setProfile({...profile,[k]:e.target.value})}/>:<input required value={profile[k]} onChange={e=>setProfile({...profile,[k]:e.target.value})}/>} {(k==="cover"||k==="outfit")&&<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void action(()=>uploadPhoto(k,f),"Photo uploaded. Save profile to publish it.")}}/>}</label>)}</div><button className="admin-primary" disabled={busy}>Save profile</button></form>}
 {tab==="insights"&&<form className="admin-panel" onSubmit={e=>{e.preventDefault();void action(()=>saveSettings("insights"),"Insights updated.")}}><h2>Audience &amp; performance</h2><p>Update the values from your Instagram dashboard. Percentages and the public charts will refresh when saved.</p><div className="admin-fields">{(Object.keys(insightLabels) as (keyof Insight)[]).map(k=><label key={k}>{insightLabels[k]}<input required type={typeof insightSeed[k]==="number"?"number":"text"} step="any" value={insights[k]} onChange={e=>setInsights({...insights,[k]:typeof insightSeed[k]==="number"?e.target.valueAsNumber:e.target.value})}/></label>)}</div><button className="admin-primary" disabled={busy}>Save insights</button></form>}</>}
 </main>
}
