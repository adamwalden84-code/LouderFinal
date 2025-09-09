import React, { useEffect, useMemo, useState } from "react";
import { db, onAuthReady } from "./firebase";
import {
  collection, doc, setDoc, onSnapshot, deleteDoc, serverTimestamp,
} from "firebase/firestore";

// ---------- UI helpers (dark theme) ----------
function Card({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      style={{
        background: "#000",
        border: "1px solid #333",
        borderRadius: 16,
        padding: 12,
        minHeight: 120,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        boxShadow: "0 1px 3px rgba(0,0,0,0.6)",
        color: "#fff",
      }}
      {...props}
    >
      {children}
    </div>
  );
}

function Button(
  { children, onClick, variant = "default", style, ...props }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default" | "destructive" }
) {
  const base: React.CSSProperties = {
    border: "1px solid #666",
    borderRadius: 999,
    padding: "8px 14px",
    fontWeight: 600,
    cursor: "pointer",
    color: "#000",
    background: variant === "destructive" ? "#fca5a5" : "#e5e7eb",
    boxShadow: "0 2px 6px rgba(0,0,0,.3)",
    ...(style || {}),
  };
  return <button onClick={onClick} style={base} {...props}>{children}</button>;
}

function CheckSVG({ fill = "#000", size = 20 }: { fill?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" style={{ display: "inline-block" }}>
      <path d="M7.629 13.233a1 1 0 0 1-1.414 0l-2.95-2.95a1 1 0 1 1 1.414-1.415l2.243 2.243 6.044-6.044a1 1 0 0 1 1.414 1.414L7.63 13.233z" fill={fill}/>
    </svg>
  );
}

// ---------- People ----------
const people = [
  { name: "Lauren",  color: "#e91e63" },
  { name: "Doug",    color: "#2196f3" },
  { name: "Kristie", color: "#4caf50" },
  { name: "Adam",    color: "#ff9800" },
];

// ---------- Full lineup (same as before) ----------
const lineup: Record<string, string[]> = {
  "Thursday, Sep 18, 2025": [
    "Slayer","Rob Zombie","Marilyn Manson","Lamb of God","Down","Lorna Shore","The Story So Far",
    "Cannibal Corpse","Cavalera","Neck Deep","XweaponX","Kublai Khan TX","Exodus","State Champs",
    "Drain","From Ashes To New","Atreyu","Carcass","Municipal Waste","Haywire 617","The Black Dahlia Murder",
    "Fear Factory","Four Year Strong","Set It Off","Winds of Plague","Landmvrks","Brand of Sacrifice",
    "Catch Your Breath","Sanguisugabogg","Silly Goose","Full of Hell","Gideon","Left to Suffer","Guilt Trip",
    "If Not For Me","Colorblind","Fulci","Not Enough Space","PeelingFlesh","Mugshot","Snuffed on Sight",
    "Big Ass Truck","Imperial Tide","Sicksense",
  ],
  "Friday, Sep 19, 2025": [
    "Avenged Sevenfold","Sleep Token","Breaking Benjamin","Mudvayne","Spiritbox","All Time Low","Dream Theater",
    "Hollywood Undead","Insane Clown Posse","Dayseeker","Powerwolf","Pvris","Story of the Year","Static-X",
    "Hatebreed","Imminence","DragonForce","Alestorm","Whitechapel","Unearth","Suicide Silence","Dope",
    "Violent Vira","Hot Milk","Demon Hunter","Northlane","Gloryhammer","Of Mice & Men","Upon a Burning Body",
    "Magnolia Park","Red Jumpsuit Apparatus","Convictions","Miss May I","Thrown","War of Ages","Nonpoint",
    "Walls of Jericho","Thornhill","Liliac","Ded","Islander","Aurorawave","Savage Hands","Uncured","X-Comm",
  ],
  "Saturday, Sep 20, 2025": [
    "Deftones","Bad Omens","A Perfect Circle","I Prevail","Acid Bath","Stone Temple Pilots","Motionless In White",
    "Cypress Hill","Trivium","Chiodos","Black Veil Brides","Machine Head","Chimaira","Letlive","Left For Last",
    "August Burns Red","Ashes Remain","Superheaven","Fleshwater","Kittie","Blessthefall","Failure","Attack Attack!",
    "DevilDriver","Fight From Within","Stabbing Westward","Woe, Is Me","Spineshank","The Browning","Hawthorne Heights",
    "From First To Last","Snot","Quannic","The Funeral Portrait","The Union Underground","SpiritWorld","Ra",
    "Return to Dust","Disembodied Tyrant","Small Town Titans","Smile Empty Soul","Halocene","Versus Me",
  ],
  "Sunday, Sep 21, 2025": [
    "Bring Me The Horizon","$uicideboy$","Evanescence","Knocked Loose","In This Moment","Three Days Grace",
    "Bruce Dickinson","Slaughter to Prevail","Wage War","Flyleaf (with Lacey Sturm)","Testament","Tech N9ne",
    "Glassjaw","We Came as Romans","Crossfade","Crown the Empire","The Dillinger Escape Plan","Queensrÿche",
    "Sebastian Bach","Rev Theory","Accept","156/Silence","Hinder","Counterparts","Orthodox","Yngwie Malmsteen",
    "Memphis May Fire","The Plot in You","Escape the Fate","10 Years","Fox Lake","12 Stones","Dying Wish",
    "Sleep Theory","Norma Jean","It Dies Today","Chained Saint","Gates To Hell","Wargasm","Amira Elfeky",
    "The Haunt","Kami Kehoe","Picturesque","Enmy",
  ],
};

// ---------- Types ----------
type Mark = { id: string; day: string; band: string; person: string; color: string; createdAt?: any };
type ImageRec = { key: string; url: string; createdAt?: any };

// Helper keys
const keyFor = (day: string, band: string) => `${day}|${band}`;

// ---------- Component ----------
export default function App() {
  // local UI state
  const [activePerson, setActivePerson] = useState<{ name: string; color: string } | null>(null);
  const [undoStack, setUndoStack] = useState<string[]>([]); // track mark doc IDs to undo
  const [images, setImages] = useState<Record<string, string>>({});
  const [marks, setMarks] = useState<Mark[]>([]);
  const [roomId, setRoomId] = useState<string>("default-room");

  // derive a room from URL hash so you can share unique links
  useEffect(() => {
    const h = (window.location.hash || "").replace(/^#/, "").trim();
    const id = h || "default-room";
    if (!h) window.location.hash = id;
    setRoomId(id);
  }, []);

  // realtime listeners
  useEffect(() => {
    if (!roomId) return;
    let unsubMarks: () => void | undefined;
    let unsubImages: () => void | undefined;

    onAuthReady().then(() => {
      // marks
      const marksCol = collection(db, "rooms", roomId, "marks");
      unsubMarks = onSnapshot(marksCol, (snap) => {
        const arr: Mark[] = [];
        snap.forEach((d) => {
          const v = d.data() as Mark;
          arr.push({ ...v, id: d.id });
        });
        setMarks(arr);
      });

      // images
      const imagesCol = collection(db, "rooms", roomId, "images");
      unsubImages = onSnapshot(imagesCol, (snap) => {
        const map: Record<string, string> = {};
        snap.forEach((d) => {
          const v = d.data() as ImageRec;
          map[v.key] = v.url;
        });
        setImages(map);
      });
    });

    return () => { unsubMarks && unsubMarks(); unsubImages && unsubImages(); };
  }, [roomId]);

  // writes
  async function addMark(day: string, band: string, person: { name: string; color: string }) {
    const id = crypto.randomUUID();
    const ref = doc(db, "rooms", roomId, "marks", id);
    await setDoc(ref, { id, day, band, person: person.name, color: person.color, createdAt: serverTimestamp() });
    setUndoStack((s) => [...s, id]);
  }
  async function undo() {
    const id = undoStack[undoStack.length - 1];
    if (!id) return;
    const ref = doc(db, "rooms", roomId, "marks", id);
    await deleteDoc(ref);
    setUndoStack((s) => s.slice(0, -1));
  }

  async function setImageURL(day: string, band: string, url: string) {
    const key = keyFor(day, band);
    const ref = doc(db, "rooms", roomId, "images", key);
    await setDoc(ref, { key, url, createdAt: serverTimestamp() });
  }
  async function removeImage(day: string, band: string) {
    const key = keyFor(day, band);
    const ref = doc(db, "rooms", roomId, "images", key);
    await deleteDoc(ref);
  }

  // schedule compile
  const compiled = useMemo(() => {
    const byDay: Record<string, Array<{ band: string; time?: string; stage?: string; attendees: string[] }>> = {};
    for (const m of marks) {
      if (!byDay[m.day]) byDay[m.day] = [];
      let entry = byDay[m.day].find(e => e.band === m.band);
      if (!entry) {
        entry = { band: m.band, time: undefined, stage: undefined, attendees: [] };
        byDay[m.day].push(entry);
      }
      if (!entry.attendees.includes(m.person)) entry.attendees.push(m.person);
    }
    for (const d of Object.keys(byDay)) {
      byDay[d].sort((a,b) => a.band.localeCompare(b.band));
    }
    return byDay;
  }, [marks]);

  // downloads
  function buildScheduleCsv(compiledMap: Record<string, any[]>) {
    const rows = [["Day","Band","Attendees"]];
    for (const [day, entries] of Object.entries(compiledMap)) {
      for (const e of entries) rows.push([day, e.band, e.attendees.join("; ")]);
    }
    return rows.map(r => r.join(",")).join("\n");
  }
  function downloadText(filename: string, text: string, mime = "text/plain;charset=utf-8") {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }
  function handleGenerateScheduleDownload() {
    if (!Object.keys(compiled).length) { alert("No bands selected yet."); return; }
    const ts = new Date().toISOString().slice(0,19).replace(/[:T]/g,"-");
    downloadText(`schedule-${ts}.csv`, buildScheduleCsv(compiled), "text/csv;charset=utf-8");
  }

  // styles
  const styles = {
    page: { minHeight: "100vh", background: "#0b0b0b" },
    toolbar: {
      position:"sticky" as const, top:0, zIndex:50,
      background:"#000", color:"#fff",
      display:"flex", alignItems:"center", justifyContent:"space-between",
      gap:12, padding:12, boxShadow:"0 2px 10px rgba(0,0,0,0.6)"
    },
    pill: {
      display:"flex", alignItems:"center", gap:8, padding:"6px 10px",
      border:"1px solid #444", borderRadius:999,
      cursor:"pointer", userSelect:"none" as const, background:"#111", color:"#fff"
    },
    container: { padding:16, maxWidth:1200, margin:"0 auto" },
    day: { margin:"24px 0" },
    heading: { fontSize:24, fontWeight:800 as const, marginBottom:12, color:"#fff" },
    grid: { display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(260px, 1fr))", gap:12 },
    marks: { display:"flex", gap:8, flexWrap:"wrap" as const },
    tinyBtn: { border: "1px solid #666", borderRadius: 999, padding: "6px 10px", background:"#e5e7eb", color:"#000", cursor:"pointer" } as React.CSSProperties,
  } as const;

  return (
    <div style={styles.page}>
      {/* Toolbar */}
      <div style={styles.toolbar}>
        <div style={{ display:"flex", gap:10, flexWrap:"wrap" as const }}>
          {people.map((p) => {
            const active = activePerson?.name === p.name;
            return (
              <div
                key={p.name}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("person", JSON.stringify(p))}
                onClick={() => setActivePerson(active ? null : p)}
                style={{
                  ...styles.pill,
                  border: active ? "2px solid #2563eb" : "1px solid #444",
                  background: active ? "#1e3a8a" : "#111",
                }}
                title={`Click to select ${p.name}, or drag onto a band card`}
              >
                <CheckSVG fill={p.color} /><span style={{ fontWeight:600 }}>{p.name}</span>
              </div>
            );
          })}
        </div>
        <div style={{ display:"flex", gap:8 }}>
          <Button onClick={handleGenerateScheduleDownload}>Generate schedule</Button>
          <Button onClick={undo} variant="destructive">Undo</Button>
        </div>
      </div>

      {/* Content */}
      <div style={styles.container}>
        {Object.entries(lineup).map(([day,bands]) => (
          <section key={day} style={styles.day}>
            <h2 style={styles.heading}>{day}</h2>
            <div style={styles.grid}>
              {bands.map(band => {
                const k = keyFor(day, band);
                const imgSrc = images[k];
                return (
                  <Card
                    key={`${day}-${band}`}
                    onClick={() => { if (activePerson) addMark(day, band, activePerson); }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      const data = e.dataTransfer.getData("person");
                      if (data) addMark(day, band, JSON.parse(data));
                    }}
                  >
                    {imgSrc && (
                      <img src={imgSrc} alt={`${band} artwork`} style={{ width:"100%", height:140, objectFit:"cover", borderRadius:12, marginBottom:8 }} />
                    )}
                    <h3 style={{ fontSize:18, fontWeight:700 }}>{band}</h3>

                    <div style={{ display:"flex", gap:8, margin: "8px 0" }}>
                      <button
                        style={styles.tinyBtn}
                        onClick={(e) => {
                          e.stopPropagation();
                          const url = window.prompt("Paste an image URL (https://...)");
                          if (url) setImageURL(day, band, url);
                        }}
                      >
                        Set Image URL
                      </button>
                      {imgSrc && (
                        <button
                          style={styles.tinyBtn}
                          onClick={(e) => { e.stopPropagation(); removeImage(day, band); }}
                        >
                          Remove Image
                        </button>
                      )}
                    </div>

                    <div style={styles.marks}>
                      {marks.filter(m => m.day===day && m.band===band).map(m => (
                        <span key={m.id} title={`${m.person} selected`}><CheckSVG fill={m.color}/></span>
                      ))}
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
