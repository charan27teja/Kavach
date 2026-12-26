// Only the loopback duty desk calls this. The stable delivery ID survives
// failed responses, so retries and manual replay reach the same incident.
export function exerciseEnvelope(channel,details,people,deliveryId) {
  const source=channel==="phone"
    ? {channel,sender:"exercise-caller",transcript:details,call:{interrupted:true,seconds:12}}
    : {channel,sender:channel==="telegram"?"exercise-chat":"exercise-handset",text:details};
  return {source,simulated:true,deliveryId,region:"hyderabad",hazard:"flood",priority:"urgent",people};
}

export async function sendDelivery(payload,api,progress,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))) {
  for(let attempt=1;;attempt++) {
    progress(attempt);
    try {
      const receipt=await api("command/intake/deliveries",payload);
      const saved=receipt?.incident?.simulation;
      if(receipt?.simulated!==true || !receipt.incident?.id ||
          saved?.deliveryId!==payload.deliveryId || saved?.channel!==payload.source.channel)
        throw Error("The desk returned a different receipt.");
      return receipt;
    } catch(error) {
      if(attempt>=3 || (error.status && error.status<500 && ![408,429].includes(error.status))) throw error;
      await wait(500*attempt);
    }
  }
}
