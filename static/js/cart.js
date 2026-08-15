const box = document.getElementById("cartBox");
const emptyBox = document.getElementById("emptyCart");
const totalBox = document.getElementById("cartTotal");
const summaryBox = document.getElementById("cartSummary");

loadCart();

function loadCart(){
  fetch("/cart/api/")
    .then(res => res.json())
    .then(data => {

      box.innerHTML = "";
      let total = 0;

      if(!data || data.length === 0){
        emptyBox.classList.remove("hidden");
        summaryBox.classList.add("hidden");
        return;
      }

      emptyBox.classList.add("hidden");
      summaryBox.classList.remove("hidden");

      data.forEach(item => {

        const itemTotal = item.price * item.quantity;
        total += itemTotal;

        const img = item.image ? item.image : "/static/images/ui/no-image.jpg";

        box.innerHTML += `
          <div class="bg-white rounded-xl shadow p-4 flex gap-3">

            <img src="${img}"
                 class="w-20 h-20 object-cover rounded-lg">

            <div class="flex-1">

              <h3 class="font-semibold text-sm">${item.product_name}</h3>

              <p class="text-xs text-gray-500">${item.sku || ""}</p>

              <p class="text-lg font-bold text-green-700">
                ${item.price} FCFA
              </p>


              <div class="flex items-center gap-2 mt-1">

                <button onclick="changeQty(${item.id}, ${item.quantity - 1})"
                  class="w-7 h-7 flex items-center justify-center border rounded-full text-sm hover:bg-gray-100">
                  −
                </button>

                <span class="text-sm font-semibold">${item.quantity}</span>

                <button onclick="changeQty(${item.id}, ${item.quantity + 1})"
                  class="w-7 h-7 flex items-center justify-center border rounded-full text-sm hover:bg-gray-100">
                  +
                </button>

              </div>


            </div>

                <button onclick="removeItem(${item.id})"
                  class="text-gray-400 hover:text-red-600 transition"
                  title="Supprimer">

                  <svg xmlns="http://www.w3.org/2000/svg"
                      class="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor">
                    <path stroke-linecap="round"
                          stroke-linejoin="round"
                          stroke-width="1.8"
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7h6m2 0H7m3-3h4a1 1 0 011 1v1H9V5a1 1 0 011-1z"/>
                  </svg>

                </button>



          </div>
        `;
      });

      totalBox.innerHTML = `<span class="text-2xl font-extrabold text-black">${total} FCFA</span>`;
    });
}

function removeItem(id){
  fetch(`/cart/api/remove/${id}/`, {
    method: "DELETE",
    headers:{
      "X-CSRFToken": csrftoken
    }
  })
  .then(res => {
    if(!res.ok){
      throw new Error("Erreur suppression");
    }
    return res.json();
  })
  .then(() => {
    loadCart();
    updateCartBadge();
  })
  .catch(err => console.error(err));
}

function goToCheckout(){
  window.location.href = "/orders/checkout/";
}


function changeQty(id, qty){

  if(qty < 1) return;

  fetch(`/cart/api/update/${id}/`, {
    method: "POST",
    headers:{
      "Content-Type": "application/json",
      "X-CSRFToken": csrftoken
    },
    body: JSON.stringify({ quantity: qty })
  })
  .then(res => res.json())
  .then(() => {
    loadCart();
    updateCartBadge();
  })
  .catch(err => console.error(err));
}
