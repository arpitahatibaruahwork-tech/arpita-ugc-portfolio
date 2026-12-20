import {test} from "node:test";
import assert from "node:assert/strict";
import {parseInstagram} from "../lib/instagram.ts";
test("normalizes shared Instagram URLs and detects type",()=>{
 assert.deepEqual(parseInstagram("https://www.instagram.com/reel/DdeF_H9IBhf/?bqrl=123"),{kind:"reel",url:"https://www.instagram.com/reel/DdeF_H9IBhf/"});
 assert.deepEqual(parseInstagram("https://instagram.com/p/DetySmXiaPH"),{kind:"post",url:"https://www.instagram.com/p/DetySmXiaPH/"});
});
test("rejects unsafe or unsupported URLs",()=>{
 for(const url of ["javascript:alert(1)","https://instagram.com.evil.test/p/abc/","https://other.com/p/abc/","https://www.instagram.com/arpitahatibaruah__/","https://www.instagram.com/p/abc/embed/","http://instagram.com/p/abc","https://evil@instagram.com/p/abc","https://instagram.com:1234/p/abc"])assert.equal(parseInstagram(url),null);
});
