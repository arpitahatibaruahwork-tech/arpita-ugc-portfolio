export function parseInstagram(value:string):{url:string;kind:"reel"|"post"}|null {
 try{
 const u=new URL(value);if(u.protocol!=="https:"||!["instagram.com","www.instagram.com"].includes(u.hostname)||u.username||u.password||u.port)return null;
 const match=u.pathname.match(/^\/(reel|p)\/([A-Za-z0-9_-]+)\/?$/);if(!match)return null;
 return {url:`https://www.instagram.com/${match[1]}/${match[2]}/`,kind:match[1]==="reel"?"reel":"post"};
 }catch{return null}
}
