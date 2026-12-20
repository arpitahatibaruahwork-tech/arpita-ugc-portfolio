import {createClient} from "@supabase/supabase-js";
import {entrySeed,profileSeed,insightSeed,type Entry,type Profile,type Insight} from "./seed";
export function configured(){return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)}
export function instagram(handle:string){return "https://www.instagram.com/"+encodeURIComponent(handle)+"/"}
export async function loadPublic(){
 let profile:Profile=profileSeed,insights:Insight=insightSeed,entries:Entry[]=entrySeed;
 if(configured()){
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(url,init)=>fetch(url,{...init,cache:"no-store"})}});
 const [settings,media]=await Promise.all([db.from("portfolio_settings").select("profile,insights").eq("id",1).single(),db.from("portfolio_entries").select("*").eq("status","published").order("position").order("id")]);
 if(settings.error||media.error)throw new Error("Portfolio data unavailable; verify Supabase configuration.");
 profile=settings.data.profile;insights=settings.data.insights;entries=media.data;
 }
 const content = entries.flatMap(({ id, kind, url }) =>
   kind === "reel" || kind === "post" ? [{ id, kind, url }] : []
 );
 return {profile,insights,content,brands:entries.filter(e=>e.kind==="brand"),testimonials:entries.filter(e=>e.kind==="testimonial")};
}
