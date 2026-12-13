"use client";
import {useEffect,useState} from "react";
export default function Splash(){
  const [show,setShow]=useState(false);
  useEffect(()=>{
    try{if(sessionStorage.getItem("splash"))return;sessionStorage.setItem("splash","1")}catch{}
    setShow(true);
    const t=setTimeout(()=>setShow(false),1800);
    return()=>clearTimeout(t);
  },[]);
  if(!show)return null;
  return <div className="splash" onClick={()=>setShow(false)}>
    <div className="splashcard">
      <img src="/icon.svg" alt="Schedule Maker logo" width={96} height={96}/>
      <h2>Schedule Maker</h2>
      <p>Weekly staff scheduling</p>
    </div>
  </div>;
}
