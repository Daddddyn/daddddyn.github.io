/* Opening names by move sequence (longest match wins). Hand-written, ~90 well-known lines. */
(function(root){
const L=`e4|King's Pawn Game
e4 e5|King's Pawn Game: Open Game
e4 e5 Nf3|King's Knight Opening
e4 e5 Nf3 Nc6|King's Knight: Open Game
e4 e5 Nf3 Nc6 Bc4|Italian Game
e4 e5 Nf3 Nc6 Bc4 Bc5|Italian Game: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 c3|Italian Game: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Nf6|Italian Game: Two Knights Defense
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5|Two Knights: Fried Liver Attack setup
e4 e5 Nf3 Nc6 Bb5|Ruy Lopez
e4 e5 Nf3 Nc6 Bb5 a6|Ruy Lopez: Morphy Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O|Ruy Lopez: Closed
e4 e5 Nf3 Nc6 Bb5 Nf6|Ruy Lopez: Berlin Defense
e4 e5 Nf3 Nc6 d4|Scotch Game
e4 e5 Nf3 Nc6 d4 exd4 Nxd4|Scotch Game: Main Line
e4 e5 Nf3 Nc6 Nc3|Four Knights / Three Knights
e4 e5 Nf3 Nc6 Nc3 Nf6|Four Knights Game
e4 e5 Nf3 Nf6|Petrov's Defense
e4 e5 Nf3 d6|Philidor Defense
e4 e5 f4|King's Gambit
e4 e5 f4 exf4|King's Gambit Accepted
e4 e5 Nc3|Vienna Game
e4 e5 Bc4|Bishop's Opening
e4 e5 d4|Center Game
e4 c5|Sicilian Defense
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3|Sicilian Defense: Open
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6|Sicilian Defense: Najdorf Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6|Sicilian Defense: Dragon Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4|Sicilian Defense: Open (…Nc6)
e4 c5 Nf3 e6|Sicilian Defense: French Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6|Sicilian Defense: Kan Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6|Sicilian Defense: Accelerated Dragon
e4 c5 Nf3 Nc6 Bb5|Sicilian Defense: Rossolimo
e4 c5 c3|Sicilian Defense: Alapin
e4 c5 Nc3|Sicilian Defense: Closed
e4 e6|French Defense
e4 e6 d4 d5|French Defense: Normal
e4 e6 d4 d5 e5|French Defense: Advance
e4 e6 d4 d5 Nc3|French Defense: Classical / Winawer setup
e4 e6 d4 d5 Nc3 Bb4|French Defense: Winawer
e4 e6 d4 d5 Nd2|French Defense: Tarrasch
e4 c6|Caro-Kann Defense
e4 c6 d4 d5 e5|Caro-Kann: Advance Variation
e4 c6 d4 d5 Nc3 dxe4 Nxe4|Caro-Kann: Classical
e4 d5|Scandinavian Defense
e4 d5 exd5 Qxd5|Scandinavian: Main Line
e4 d5 exd5 Nf6|Scandinavian: Modern Variation
e4 d6|Pirc / Modern Defense setup
e4 d6 d4 Nf6 Nc3 g6|Pirc Defense
e4 g6|Modern Defense
e4 Nf6|Alekhine's Defense
d4|Queen's Pawn Game
d4 d5|Queen's Pawn Game: Closed
d4 d5 c4|Queen's Gambit
d4 d5 c4 dxc4|Queen's Gambit Accepted
d4 d5 c4 e6|Queen's Gambit Declined
d4 d5 c4 e6 Nc3 Nf6|Queen's Gambit Declined: Orthodox
d4 d5 c4 c6|Slav Defense
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6|Semi-Slav Defense
d4 d5 Nf3 Nf6 Bf4|London System
d4 Nf6 Nf3 e6 Bf4|London System
d4 d5 Bf4|London System
d4 Nf6|Indian Defense
d4 Nf6 c4 g6|King's Indian / Grünfeld complex
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6|King's Indian Defense
d4 Nf6 c4 g6 Nc3 d5|Grünfeld Defense
d4 Nf6 c4 e6|Indian Defense: …e6
d4 Nf6 c4 e6 Nc3 Bb4|Nimzo-Indian Defense
d4 Nf6 c4 e6 Nf3 b6|Queen's Indian Defense
d4 Nf6 c4 e6 g3|Catalan Opening
d4 Nf6 c4 c5 d5|Benoni Defense
d4 f5|Dutch Defense
d4 f5 g3 Nf6 Bg2 g6|Dutch Defense: Leningrad
d4 d5 Nf3 Nf6 e3|Colle System
c4|English Opening
c4 e5|English Opening: Reversed Sicilian
c4 c5|English Opening: Symmetrical
c4 Nf6|English Opening: Anglo-Indian
Nf3|Réti Opening
Nf3 d5 c4|Réti Opening: Queen's Gambit transposition
Nf3 d5 g3|King's Indian Attack setup
Nf3 Nf6 c4|English Opening: Anglo-Indian
f4|Bird's Opening
b3|Nimzo-Larsen Attack
g3|Hungarian Opening
b4|Polish Opening (Sokolsky)
e4 b6|Owen's Defense
e4 Nc6|Nimzowitsch Defense
e4 a6|St. George Defense`;
const OPEN=L.split('\n').map(l=>{const[a,n]=l.split('|');return{seq:a.split(' '),name:n}});
function nameFor(sans){let best=null;const strip=s=>s.replace(/[+#]/g,'');for(const o of OPEN){if(o.seq.length>sans.length)continue;let ok=true;for(let i=0;i<o.seq.length;i++)if(strip(sans[i])!==o.seq[i]){ok=false;break}if(ok&&(!best||o.seq.length>best.seq.length))best=o}return best?best.name:null}
const API={nameFor,OPEN};if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.Openings=API;
})(typeof self!=='undefined'?self:this);
