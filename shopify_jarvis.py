import json
import urllib.parse
import urllib.request

import streamlit as st

API = "2026-10"


def _post(url, data, headers):
    req = urllib.request.Request(url, data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def _token(shop):
    data = urllib.parse.urlencode({
        "grant_type": "client_credentials",
        "client_id": st.secrets["SHOPIFY_CLIENT_ID"],
        "client_secret": st.secrets["SHOPIFY_CLIENT_SECRET"],
    }).encode()
    res = _post(f"https://{shop}.myshopify.com/admin/oauth/access_token", data,
                {"Content-Type": "application/x-www-form-urlencoded"})
    return res["access_token"]


def _graphql(shop, token, query, variables):
    res = _post(f"https://{shop}.myshopify.com/admin/api/{API}/graphql.json",
                json.dumps({"query": query, "variables": variables}).encode(),
                {"Content-Type": "application/json",
                 "X-Shopify-Access-Token": token})
    if res.get("errors"):
        raise RuntimeError(res["errors"])
    return res["data"]


def _revisar(resultado):
    if resultado["userErrors"]:
        raise RuntimeError(resultado["userErrors"])
    return resultado


def subir_producto(titulo, descripcion, precio):
    shop = st.secrets["SHOPIFY_SHOP"]
    token = _token(shop)

    creado = _revisar(_graphql(shop, token, """
        mutation($product: ProductCreateInput!) {
          productCreate(product: $product) {
            product { id variants(first: 1) { nodes { id } } }
            userErrors { field message }
          }
        }""", {"product": {"title": titulo, "descriptionHtml": descripcion,
                           "status": "DRAFT"}})["productCreate"])

    producto = creado["product"]
    _revisar(_graphql(shop, token, """
        mutation($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
          productVariantsBulkUpdate(productId: $productId, variants: $variants) {
            userErrors { field message }
          }
        }""", {"productId": producto["id"],
               "variants": [{"id": producto["variants"]["nodes"][0]["id"],
                             "price": f"{precio:.2f}"}]})
             ["productVariantsBulkUpdate"])


def panel_shopify():
    with st.expander("🛒 Subir producto a Shopify"):
        with st.form("nuevo_producto", clear_on_submit=False):
            titulo = st.text_input("Nombre del producto")
            descripcion = st.text_area("Descripción")
            precio = st.number_input("Precio", min_value=0.0, step=50.0)
            enviar = st.form_submit_button("Subir como borrador")

        if enviar:
            if not titulo.strip() or precio <= 0:
                st.warning("Pon el nombre y un precio mayor que 0.")
                return
            try:
                subir_producto(titulo.strip(), descripcion, precio)
                st.success("Producto subido como borrador. Revísalo en Shopify.")
            except Exception as e:
                st.error(f"No se pudo subir: {e}")
