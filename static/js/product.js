let variants = [];
let selectedColor = null;
let selectedSize = null;
let selectedVariant = null;

const priceBox = document.getElementById("priceBox");
const stockBox = document.getElementById("stockBox");
const addBtn = document.getElementById("addBtn");
const mainImage = document.getElementById("mainImage");

const colorSection = document.getElementById("colorSection");
const sizeSection = document.getElementById("sizeSection");

const colorBox = document.getElementById("colorOptions");
const sizeBox = document.getElementById("sizeOptions");

/* ================= FETCH PRODUIT ================= */

fetch(`/api/products/${PRODUCT_SLUG}/`)
.then(res => {
  if(!res.ok) throw new Error("Produit introuvable");
  return res.json();
})
.then(data => {

  document.getElementById("productName").innerText = data.name;
  document.getElementById("productDescription").innerText = data.description;

  variants = data.variants.filter(v => v.is_active);

  if(variants.length === 0){
    stockBox.innerHTML = "Produit indisponible";
    return;
  }

  // Toujours afficher une image par défaut
  mainImage.src = variants[0].image || "/static/images/ui/no-image.jpg";

  renderColors();
  renderSizes();
  autoSelectIfSingleOption();

})
.catch(()=>{
  stockBox.innerText = "Produit indisponible";
});

/* ================= COLORS ================= */

function renderColors(){
  const colors = [...new Set(variants.map(v => v.color).filter(Boolean))];

  if(colors.length === 0){
    colorSection.classList.add("hidden");
    return;
  }

  colorSection.classList.remove("hidden");
  colorBox.innerHTML = "";

  colors.forEach(color=>{
    colorBox.innerHTML += `
      <button onclick="selectColor('${color.replace(/'/g,"\\'")}')"
        class="variant-btn color-btn px-4 py-2 border rounded-full text-sm">
        ${color}
      </button>`;
  });
}

/* ================= SIZES ================= */

function renderSizes(){
  const sizes = [...new Set(variants.map(v => v.size).filter(Boolean))];

  if(sizes.length === 0){
    sizeSection.classList.add("hidden");
    return;
  }

  sizeSection.classList.remove("hidden");
  sizeBox.innerHTML = "";

  sizes.forEach(size=>{
    sizeBox.innerHTML += `
      <button onclick="selectSize('${size.replace(/'/g,"\\'")}')"
        class="variant-btn size-btn px-4 py-2 border rounded-full text-sm">
        ${size}
      </button>`;
  });
}

/* ================= AUTO SELECT ================= */

function autoSelectIfSingleOption(){

  if(variants.length === 1){
    selectedVariant = variants[0];
    updateFromVariant(selectedVariant);
    return;
  }

  const colors = [...new Set(variants.map(v => v.color).filter(Boolean))];
  const sizes = [...new Set(variants.map(v => v.size).filter(Boolean))];

  if(colors.length === 1){
    selectedColor = colors[0];
    highlightSelected("color-btn", selectedColor);
  }

  if(sizes.length === 1){
    selectedSize = sizes[0];
    highlightSelected("size-btn", selectedSize);
  }

  updateVariant();
}

/* ================= SELECTION ================= */

function selectColor(color){
  selectedColor = color;
  highlightSelected("color-btn", color);
  updateVariant();
}

function selectSize(size){
  selectedSize = size;
  highlightSelected("size-btn", size);
  updateVariant();
}

/* ================= HIGHLIGHT ================= */

function highlightSelected(className, value){
  document.querySelectorAll("." + className).forEach(btn=>{
    if(btn.innerText === value){
      btn.classList.add("bg-black","text-white");
    }else{
      btn.classList.remove("bg-black","text-white");
    }
  });
}

/* ================= VARIANT LOGIC ================= */

function updateVariant(){

  selectedVariant = variants.find(v =>
    (selectedColor ? v.color === selectedColor : true) &&
    (selectedSize ? v.size === selectedSize : true)
  );

  if(!selectedVariant){
    resetUI("Choisissez vos options");
    return;
  }

  if(selectedVariant.stock <= 0){
    resetUI("Rupture de stock");
    return;
  }

  updateFromVariant(selectedVariant);
}

/* ================= CENTRAL UPDATE ================= */

function updateFromVariant(v){
  updatePrice(v);
  updateStock(v);
  updateImage(v);
  enableButton();
}

/* ================= UI HELPERS ================= */

function resetUI(message){
  priceBox.innerHTML = "";
  stockBox.innerHTML = `<span class="text-red-500">${message}</span>`;
  disableButton();
}

function updatePrice(v){
  if(v.promo_price){
    priceBox.innerHTML = `
      <span class="line-through text-gray-400 text-sm mr-2">
        ${v.price} FCFA
      </span>
      <span class="text-red-600 text-3xl font-extrabold">
        ${v.promo_price} FCFA
      </span>
    `;
  } else {
    priceBox.innerHTML = `
      <span class="text-green-700 text-3xl font-extrabold">
        ${v.price} FCFA
      </span>
    `;
  }
}


function updateStock(v){
  stockBox.innerHTML = `<span class="text-green-600 text-sm">En stock : ${v.stock}</span>`;
}

function updateImage(v){
  if(!v.image) return;
  mainImage.classList.add("opacity-50");
  setTimeout(()=>{
    mainImage.src = v.image;
    mainImage.classList.remove("opacity-50");
  },150);
}

function disableButton(){
  addBtn.disabled = true;
  addBtn.classList.add("opacity-50");
}

function enableButton(){
  addBtn.disabled = false;
  addBtn.classList.remove("opacity-50");
}

/* ================= ADD TO CART ================= */

addBtn.addEventListener("click",()=>{

  if(!selectedVariant){
    alert("Veuillez choisir une variante.");
    return;
  }

  fetch("/cart/api/add/",{
    method:"POST",
    headers:{
      "Content-Type":"application/json",
      "X-CSRFToken":csrftoken
    },
    body:JSON.stringify({
      variant_id:selectedVariant.id,
      quantity:1
    })
  })
  .then(res=>res.json())
  .then(data=>{
    console.log("RESPONSE:", data);
    if(data.success){
      updateCartBadge();
      addBtn.innerText="Ajouté ✔";
      setTimeout(()=>addBtn.innerText="Ajouter au panier",1200);
    }else{
      alert(data.error);
    }
  })
  .catch(()=>{
    alert("Erreur panier");
  });

});

/* ================= BADGE ================= */

function updateCartBadge(){
  fetch("/cart/api/count/")
  .then(res=>res.json())
  .then(data=>{
      document.getElementById("cartCount").innerText = data.count;
      console.log("mobile badge", document.getElementById("mobileCartCount"))
      document.getElementById("mobileCartCount").innerText = data.count;
  });
}
