const app = document.getElementById("app");
const homeButton = document.getElementById("homeButton");

const lightbox = document.getElementById("lightbox");
const lightboxImage = document.getElementById("lightboxImage");
const lightboxTitle = document.getElementById("lightboxTitle");
const imageCounter = document.getElementById("imageCounter");
const lightboxStage = document.querySelector(".lightbox-stage");
const lightboxBottom = document.querySelector(".lightbox-bottom");

const closeLightboxButton = document.getElementById("closeLightbox");
const previousImageButton = document.getElementById("previousImage");
const nextImageButton = document.getElementById("nextImage");

let products = [];
let currentProduct = null;
let currentCategory = null;
let currentImages = [];
let currentImageIndex = 0;
let firstPageRender = true;
let renderToken = 0;

let zoomLevel = 1;
let panX = 0;
let panY = 0;
let dragging = false;
let dragStartX = 0;
let dragStartY = 0;
let hoverTimers = [];

console.log("SHTYJ QC zoom fix loaded");

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function encodePathPart(value) {
    return encodeURIComponent(value);
}

function formatNumber(number) {
    return String(number).padStart(2, "0");
}

function categoryLabel(category) {
    return category
        .split("-")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
}

function buildProductCoverPath(product) {
    return [
        "qc",
        encodePathPart(product.folder),
        encodePathPart(product.cover || "cover.jpg")
    ].join("/");
}

function wait(milliseconds) {
    return new Promise((resolve) => {
        window.setTimeout(resolve, milliseconds);
    });
}

function clearHoverTimers() {
    hoverTimers.forEach((timer) => clearInterval(timer));
    hoverTimers = [];
}

function revealItems() {
    const items = app.querySelectorAll(".reveal-item");

    items.forEach((item, index) => {
        const limitedIndex = Math.min(index, 14);

        item.style.setProperty(
            "--reveal-delay",
            `${limitedIndex * 42}ms`
        );
    });

    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            items.forEach((item) => {
                item.classList.add("is-visible");
            });
        });
    });
}

async function renderPage(
    html,
    {
        transition = true,
        scrollToTop = true
    } = {}
) {
    clearHoverTimers();

    const thisRender = ++renderToken;

    if (transition && !firstPageRender) {
        app.classList.add("page-leaving");
        await wait(150);
    }

    if (thisRender !== renderToken) {
        return false;
    }

    app.innerHTML = html;
    app.classList.remove("page-leaving");

    app.classList.remove("page-entering");
    void app.offsetWidth;
    app.classList.add("page-entering");

    revealItems();

    if (scrollToTop) {
        window.scrollTo({
            top: 0,
            behavior: firstPageRender ? "auto" : "smooth"
        });
    }

    firstPageRender = false;
    return true;
}

function updateUrl(productName = null, category = null) {
    const url = new URL(window.location.href);

    if (productName) {
        url.searchParams.set("product", productName);
    } else {
        url.searchParams.delete("product");
    }

    if (category) {
        url.searchParams.set("category", category);
    } else {
        url.searchParams.delete("category");
    }

    window.history.pushState({}, "", url);
}

async function fetchJson(path) {
    const response = await fetch(path);

    if (!response.ok) {
        throw new Error(`Could not load ${path}`);
    }

    return response.json();
}

async function loadProducts() {
    try {
        const data = await fetchJson("products.json");

        if (!Array.isArray(data.products)) {
            throw new Error("products.json does not contain a products array");
        }

        products = data.products;
        await openPageFromUrl();
    } catch (error) {
        console.error(error);

        await renderPage(
            `
                <section class="error-message reveal-item">
                    The archive could not load.
                    Make sure Live Server is running and products.json is valid.
                </section>
            `,
            {
                transition: false
            }
        );
    }
}

async function openPageFromUrl() {
    const parameters = new URLSearchParams(window.location.search);

    const requestedProduct = parameters.get("product");
    const requestedCategory = parameters.get("category");

    if (!requestedProduct) {
        await showHomepage(false);
        return;
    }

    const product = products.find((item) => {
        return item.name === requestedProduct;
    });

    if (!product) {
        await showHomepage(false);
        return;
    }

    if (
        requestedCategory &&
        product.categories.includes(requestedCategory)
    ) {
        await showGallery(product, requestedCategory, false);
        return;
    }

    await showProduct(product, false);
}

async function loadCategoryImages(product, category) {
    const basePath = [
        "qc",
        encodePathPart(product.folder),
        encodePathPart(category)
    ].join("/");

    try {
        const filenames = await fetchJson(`${basePath}/photos.json`);

        if (!Array.isArray(filenames)) {
            return [];
        }

        return filenames.map((filename) => {
            return `${basePath}/${encodePathPart(filename)}`;
        });
    } catch (error) {
        console.warn(error);
        return [];
    }
}

async function loadProductPreviewImages(product) {
    const previewImages = [buildProductCoverPath(product)];

    for (const category of product.categories) {
        if (previewImages.length >= 4) {
            break;
        }

        const images = await loadCategoryImages(product, category);

        if (images.length > 0) {
            previewImages.push(images[0]);
        }
    }

    return [...new Set(previewImages)];
}

function startProductHoverPreview(card, image, previewImages) {
    if (previewImages.length < 2) {
        return;
    }

    let previewIndex = 0;
    let interval = null;

    const swapImage = () => {
        previewIndex = (previewIndex + 1) % previewImages.length;
        image.classList.add("preview-swapping");

        window.setTimeout(() => {
            image.src = previewImages[previewIndex];
            image.classList.remove("preview-swapping");
        }, 130);
    };

    card.addEventListener("mouseenter", () => {
        if (interval) {
            return;
        }

        interval = window.setInterval(swapImage, 1050);
        hoverTimers.push(interval);
    });

    card.addEventListener("mouseleave", () => {
        if (interval) {
            clearInterval(interval);
            interval = null;
        }

        previewIndex = 0;
        image.classList.add("preview-swapping");

        window.setTimeout(() => {
            image.src = previewImages[0];
            image.classList.remove("preview-swapping");
        }, 130);
    });
}

async function showHomepage(pushHistory = true) {
    currentProduct = null;
    currentCategory = null;

    if (pushHistory) {
        updateUrl();
    }

    const productCards = products.map((product, index) => {
        const safeName = escapeHtml(product.name);
        const safeSeason = escapeHtml(product.season);
        const safeCover = buildProductCoverPath(product);

        return `
            <button
                class="product-card reveal-item"
                data-product-index="${index}"
                aria-label="Open ${safeName}"
            >
                <div class="product-cover">
                    <img
                        src="${safeCover}"
                        alt="${safeName}"
                        data-preview-image
                        onerror="this.style.display='none'"
                    >
                </div>

                <div class="product-information">
                    <span class="product-number">
                        ${formatNumber(index + 1)}
                    </span>

                    <div>
                        <span class="product-name">${safeName}</span>
                        <span class="product-season">${safeSeason}</span>
                    </div>

                    <span class="product-enter">
                        View archive
                        <span class="product-enter-arrow">→</span>
                    </span>
                </div>
            </button>
        `;
    }).join("");

    const rendered = await renderPage(`
        <section class="archive-intro reveal-item">
            <div>
                <p class="eyebrow">Digital QC Index</p>
                <h1 class="display-title">Product<br>Archive</h1>
            </div>

            <p class="intro-copy">
                A categorized visual record of production details,
                construction, finishes, tags, hardware and garment
                presentation.
            </p>
        </section>

        <p class="section-label reveal-item">Available products</p>

        <section class="product-list">
            ${productCards}
        </section>
    `);

    if (!rendered) {
        return;
    }

    const cards = [...document.querySelectorAll(".product-card")];

    cards.forEach((button) => {
        button.addEventListener("click", () => {
            const index = Number(button.dataset.productIndex);
            showProduct(products[index]);
        });
    });

    await Promise.all(
        cards.map(async (card) => {
            const index = Number(card.dataset.productIndex);
            const product = products[index];
            const image = card.querySelector("[data-preview-image]");
            const previewImages = await loadProductPreviewImages(product);

            startProductHoverPreview(card, image, previewImages);
        })
    );
}

async function showProduct(product, pushHistory = true) {
    currentProduct = product;
    currentCategory = null;

    if (pushHistory) {
        updateUrl(product.name);
    }

    await renderPage(
        `
            <section class="loading-screen">
                <p>Loading categories</p>
            </section>
        `,
        {
            transition: true
        }
    );

    const categoryData = await Promise.all(
        product.categories.map(async (category) => {
            const images = await loadCategoryImages(product, category);

            return {
                category,
                count: images.length,
                preview: images[0] || null
            };
        })
    );

    const visibleCategories = categoryData.filter((item) => {
        return item.count > 0;
    });

    const categoryCards = visibleCategories.map((item) => {
        const safeCategory = escapeHtml(item.category);
        const displayName = escapeHtml(categoryLabel(item.category));

        const previewMarkup = item.preview
            ? `
                <img
                    src="${item.preview}"
                    alt="${displayName} preview"
                    loading="lazy"
                >
            `
            : `
                <div class="category-preview-placeholder">
                    No preview
                </div>
            `;

        return `
            <button
                class="category-preview-card reveal-item"
                data-category="${safeCategory}"
            >
                <div class="category-preview-image">
                    ${previewMarkup}
                </div>

                <div class="category-preview-info">
                    <div class="category-preview-top">
                        <span class="category-preview-name">
                            ${displayName}
                        </span>

                        <span class="category-preview-arrow">
                            →
                        </span>
                    </div>

                    <span class="category-preview-count">
                        ${item.count}
                        ${item.count === 1 ? "image" : "images"}
                    </span>
                </div>
            </button>
        `;
    }).join("");

    const safeName = escapeHtml(product.name);
    const safeSeason = escapeHtml(product.season);
    const safeCover = buildProductCoverPath(product);

    const rendered = await renderPage(`
        <button id="backToProducts" class="back-link reveal-item">
            ← All products
        </button>

        <section class="product-hero reveal-item">
            <div class="product-hero-image">
                <img
                    src="${safeCover}"
                    alt="${safeName}"
                    onerror="this.style.display='none'"
                >
            </div>

            <div class="product-hero-information">
                <div>
                    <p class="eyebrow">QC Product Archive</p>
                    <h1 class="product-hero-title">${safeName}</h1>
                    <p class="product-hero-season">${safeSeason}</p>
                </div>

                <div class="product-hero-index">
                    <span>
                        ${visibleCategories.length}
                        ${visibleCategories.length === 1
                            ? "category"
                            : "categories"}
                    </span>

                    <span>SHTYJ</span>
                </div>
            </div>
        </section>

        <section class="reveal-item">
            <p class="eyebrow">Select a category</p>
            <h2 class="categories-title">Image Index</h2>
        </section>

        ${
            visibleCategories.length > 0
                ? `
                    <div class="category-preview-grid">
                        ${categoryCards}
                    </div>
                `
                : `
                    <section class="empty-message reveal-item">
                        No photographs are currently available.
                    </section>
                `
        }
    `);

    if (!rendered) {
        return;
    }

    document
        .getElementById("backToProducts")
        .addEventListener("click", showHomepage);

    document
        .querySelectorAll(".category-preview-card")
        .forEach((button) => {
            button.addEventListener("click", () => {
                showGallery(product, button.dataset.category);
            });
        });
}

async function showGallery(
    product,
    category,
    pushHistory = true
) {
    currentProduct = product;
    currentCategory = category;

    if (pushHistory) {
        updateUrl(product.name, category);
    }

    await renderPage(
        `
            <section class="loading-screen">
                <p>Loading photographs</p>
            </section>
        `,
        {
            transition: true
        }
    );

    currentImages = await loadCategoryImages(product, category);

    const galleryItems = currentImages.map((imagePath, index) => {
        const safeProductName = escapeHtml(product.name);
        const safeCategory = escapeHtml(categoryLabel(category));

        return `
            <button
                class="gallery-item reveal-item"
                data-image-index="${index}"
                aria-label="Open image ${index + 1}"
            >
                <img
                    src="${imagePath}"
                    alt="${safeProductName} ${safeCategory} QC image ${index + 1}"
                    loading="lazy"
                >
            </button>
        `;
    }).join("");

    const rendered = await renderPage(`
        <button id="backToProduct" class="back-link reveal-item">
            ← ${escapeHtml(product.name)}
        </button>

        <section class="gallery-header reveal-item">
            <div>
                <p class="eyebrow">QC Category</p>
                <h1 class="gallery-title">
                    ${escapeHtml(categoryLabel(category))}
                </h1>
            </div>

            <div class="gallery-information">
                <p class="gallery-product">
                    ${escapeHtml(product.name)}
                </p>

                <p class="gallery-count">
                    ${currentImages.length}
                    ${currentImages.length === 1
                        ? "photograph"
                        : "photographs"}
                </p>
            </div>
        </section>

        ${
            currentImages.length > 0
                ? `<section class="gallery">${galleryItems}</section>`
                : `
                    <section class="empty-message reveal-item">
                        No photographs are currently available.
                    </section>
                `
        }
    `);

    if (!rendered) {
        return;
    }

    document
        .getElementById("backToProduct")
        .addEventListener("click", () => {
            showProduct(product);
        });

    document.querySelectorAll(".gallery-item").forEach((button) => {
        button.addEventListener("click", () => {
            openLightbox(Number(button.dataset.imageIndex));
        });
    });
}

function ensureLightboxTools() {
    if (document.getElementById("zoomInButton")) {
        return;
    }

    const tools = document.createElement("div");
    tools.className = "lightbox-tools";

    tools.innerHTML = `
        <button id="zoomOutButton" class="lightbox-tool">−</button>
        <button id="zoomResetButton" class="lightbox-tool">100%</button>
        <button id="zoomInButton" class="lightbox-tool">+</button>
    `;

    lightboxBottom.appendChild(tools);

    document
        .getElementById("zoomOutButton")
        .addEventListener("click", () => {
            setZoom(zoomLevel - 0.25);
        });

    document
        .getElementById("zoomResetButton")
        .addEventListener("click", resetZoom);

    document
        .getElementById("zoomInButton")
        .addEventListener("click", () => {
            setZoom(zoomLevel + 0.25);
        });
}

function applyImageTransform() {
    lightboxImage.style.transform =
        `translate(${panX}px, ${panY}px) scale(${zoomLevel})`;

    lightboxStage.classList.toggle(
        "is-zoomed",
        zoomLevel > 1
    );

    const resetButton = document.getElementById("zoomResetButton");

    if (resetButton) {
        resetButton.textContent = `${Math.round(zoomLevel * 100)}%`;
    }
}

function setZoom(nextZoom) {
    zoomLevel = Math.min(4, Math.max(1, nextZoom));

    if (zoomLevel === 1) {
        panX = 0;
        panY = 0;
    }

    applyImageTransform();
}

function resetZoom() {
    zoomLevel = 1;
    panX = 0;
    panY = 0;
    applyImageTransform();
}

function openLightbox(index) {
    if (!currentImages.length) {
        return;
    }

    ensureLightboxTools();

    currentImageIndex = index;
    resetZoom();
    updateLightbox();

    lightbox.classList.remove("hidden");
    document.body.classList.add("lightbox-open");
}

function closeLightbox() {
    lightbox.classList.add("hidden");
    document.body.classList.remove("lightbox-open");
    resetZoom();
}

function updateLightbox() {
    resetZoom();

    lightboxImage.src = currentImages[currentImageIndex];

    lightboxTitle.textContent = [
        currentProduct?.name,
        categoryLabel(currentCategory || "")
    ]
        .filter(Boolean)
        .join(" / ");

    imageCounter.textContent =
        `${formatNumber(currentImageIndex + 1)} / ` +
        `${formatNumber(currentImages.length)}`;
}

function showPreviousImage() {
    if (!currentImages.length) {
        return;
    }

    currentImageIndex =
        (currentImageIndex - 1 + currentImages.length) %
        currentImages.length;

    updateLightbox();
}

function showNextImage() {
    if (!currentImages.length) {
        return;
    }

    currentImageIndex =
        (currentImageIndex + 1) % currentImages.length;

    updateLightbox();
}

lightboxStage.addEventListener("wheel", (event) => {
    if (lightbox.classList.contains("hidden")) {
        return;
    }

    event.preventDefault();

    const direction = event.deltaY < 0 ? 0.2 : -0.2;
    setZoom(zoomLevel + direction);
}, { passive: false });

lightboxStage.addEventListener("dblclick", () => {
    if (zoomLevel === 1) {
        setZoom(2);
    } else {
        resetZoom();
    }
});

lightboxStage.addEventListener("pointerdown", (event) => {
    if (zoomLevel <= 1) {
        return;
    }

    dragging = true;
    dragStartX = event.clientX - panX;
    dragStartY = event.clientY - panY;

    lightboxStage.classList.add("is-dragging");
    lightboxStage.setPointerCapture(event.pointerId);
});

lightboxStage.addEventListener("pointermove", (event) => {
    if (!dragging) {
        return;
    }

    panX = event.clientX - dragStartX;
    panY = event.clientY - dragStartY;

    applyImageTransform();
});

function stopDragging(event) {
    dragging = false;
    lightboxStage.classList.remove("is-dragging");

    if (
        event.pointerId !== undefined &&
        lightboxStage.hasPointerCapture(event.pointerId)
    ) {
        lightboxStage.releasePointerCapture(event.pointerId);
    }
}

lightboxStage.addEventListener("pointerup", stopDragging);
lightboxStage.addEventListener("pointercancel", stopDragging);

homeButton.addEventListener("click", showHomepage);
closeLightboxButton.addEventListener("click", closeLightbox);
previousImageButton.addEventListener("click", showPreviousImage);
nextImageButton.addEventListener("click", showNextImage);

lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) {
        closeLightbox();
    }
});

document.addEventListener("keydown", (event) => {
    if (lightbox.classList.contains("hidden")) {
        return;
    }

    if (event.key === "Escape") {
        closeLightbox();
    }

    if (event.key === "ArrowLeft") {
        showPreviousImage();
    }

    if (event.key === "ArrowRight") {
        showNextImage();
    }

    if (event.key === "+" || event.key === "=") {
        setZoom(zoomLevel + 0.25);
    }

    if (event.key === "-") {
        setZoom(zoomLevel - 0.25);
    }

    if (event.key === "0") {
        resetZoom();
    }
});

window.addEventListener("popstate", openPageFromUrl);

loadProducts();
