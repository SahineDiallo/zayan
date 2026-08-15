const codBtn = document.getElementById("codBtn");
const onlineBtn = document.getElementById("onlineBtn"); // peut être null
const checkoutBtn = document.getElementById("checkoutBtn");

let paymentMethod = "delivery";

// Paiement à la livraison
codBtn.onclick = () => {
  paymentMethod = "delivery";

  codBtn.classList.add("bg-black","text-white");

  if (onlineBtn){
    onlineBtn.classList.remove("bg-black","text-white");
  }
};

// Paiement en ligne (si existe)
if (onlineBtn){
  onlineBtn.onclick = () => {
    paymentMethod = "paydunya";

    onlineBtn.classList.add("bg-black","text-white");
    codBtn.classList.remove("bg-black","text-white");
  };
}

// Validation commande
checkoutBtn.onclick = submitOrder;


// ================= SUBMIT =================

function submitOrder(){

  const fullName = document.getElementById("fullName").value.trim();
  const phone = document.getElementById("phone").value.trim();

  let hasError = false;

  if(!fullName){
    document.getElementById("errFullName").innerText = "Nom requis";
    hasError = true;
  } else {
    document.getElementById("errFullName").innerText = "";
  }

  if(!phone){
    document.getElementById("errPhone").innerText = "Téléphone requis";
    hasError = true;
  } else {
    document.getElementById("errPhone").innerText = "";
  }

  if(hasError) return;

  checkoutBtn.disabled = true;
  checkoutBtn.innerText = "Traitement...";

  fetch("/orders/create/", {
    method: "POST",
    headers:{
      "Content-Type":"application/json",
      "X-CSRFToken": csrftoken
    },
    body: JSON.stringify({
      full_name: fullName,
      phone: phone,
      payment_method: paymentMethod
    })
  })
  .then(res => res.json())
  .then(data => {

    if(!data.order_id){
      throw "Commande échouée";
    }

    if(paymentMethod === "delivery"){
      window.location.href = `/orders/confirmation/${data.order_id}/`;
      return;
    }

    if(paymentMethod === "paydunya"){
      window.location.href = `/payments/paydunya/${data.order_id}/`;
      return;
    }

  })
  .catch(()=>{
    alert("Erreur serveur");
    checkoutBtn.disabled = false;
    checkoutBtn.innerText = "Confirmer la commande →";
  });
}
