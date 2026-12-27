import React, { useState } from 'react';
import { Pencil, Plus, Trash2, UtensilsCrossed, X } from 'lucide-react';
import { ItemAddon, ItemVariant, MenuCategory, MenuItem, Restaurant } from '../types';
import {
  deleteCategory,
  deleteMenuItem,
  formatCurrency,
  safeUrl,
  saveCategory,
  saveMenuItem,
} from '../services/dataService';

interface RestaurantMenuManagerProps {
  restaurant: Restaurant;
  categories: MenuCategory[];
  items: MenuItem[];
}

export const RestaurantMenuManager: React.FC<RestaurantMenuManagerProps> = ({
  restaurant,
  categories,
  items,
}) => {
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [showCatModal, setShowCatModal] = useState(false);
  const [catForm, setCatForm] = useState({ id: '', name: '', description: '', sortOrder: 1, active: true });

  const [showItemModal, setShowItemModal] = useState(false);
  const [itemForm, setItemForm] = useState<{
    id?: string;
    categoryId: string;
    name: string;
    description: string;
    price: number;
    imageUrl: string;
    vegType: 'veg' | 'non-veg' | 'egg' | 'vegan';
    available: boolean;
    soldOut: boolean;
    popular: boolean;
    prepTimeMin: number;
    variantsText: string;
    addonsText: string;
  }>({
    categoryId: categories[0]?.id || '',
    name: '',
    description: '',
    price: 250,
    imageUrl: '',
    vegType: 'veg',
    available: true,
    soldOut: false,
    popular: false,
    prepTimeMin: 15,
    variantsText: '',
    addonsText: '',
  });

  const brand = restaurant.brandColor || '#9E1B22';
  const currency = restaurant.currency || '₹';

  const filteredItems = items.filter((i) => selectedCat === 'all' || i.categoryId === selectedCat);

  const openNewItem = () => {
    setItemForm({
      categoryId: categories[0]?.id || '',
      name: '',
      description: '',
      price: 250,
      imageUrl: '',
      vegType: 'veg',
      available: true,
      soldOut: false,
      popular: false,
      prepTimeMin: 15,
      variantsText: '',
      addonsText: '',
    });
    setShowItemModal(true);
  };

  const openEditItem = (item: MenuItem) => {
    setItemForm({
      id: item.id,
      categoryId: item.categoryId,
      name: item.name,
      description: item.description || '',
      price: item.price,
      imageUrl: item.imageUrl || '',
      vegType: item.vegType,
      available: item.available,
      soldOut: item.soldOut,
      popular: item.popular,
      prepTimeMin: item.prepTimeMin || 15,
      variantsText: (item.variants || []).map((v) => `${v.name}:${v.priceDelta}`).join(', '),
      addonsText: (item.addons || []).map((a) => `${a.name}:${a.price}`).join(', '),
    });
    setShowItemModal(true);
  };

  const parsePairs = (raw: string): { name: string; price: number }[] =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((pair) => {
        const [n, p] = pair.split(':');
        return { name: (n || '').trim(), price: Math.max(0, Number(p) || 0) };
      })
      .filter((x) => x.name.length > 0);

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catForm.name.trim()) return;
    await saveCategory(restaurant.restaurantId, {
      id: catForm.id || undefined,
      name: catForm.name,
      description: catForm.description,
      sortOrder: catForm.sortOrder,
      active: catForm.active,
    });
    setShowCatModal(false);
    setCatForm({ id: '', name: '', description: '', sortOrder: categories.length + 1, active: true });
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemForm.name.trim() || !itemForm.categoryId) return;
    const variants: ItemVariant[] = parsePairs(itemForm.variantsText).map((x) => ({
      name: x.name,
      priceDelta: x.price,
    }));
    const addons: ItemAddon[] = parsePairs(itemForm.addonsText);

    await saveMenuItem(restaurant.restaurantId, {
      id: itemForm.id,
      categoryId: itemForm.categoryId,
      name: itemForm.name,
      description: itemForm.description,
      price: Number(itemForm.price) || 0,
      imageUrl: itemForm.imageUrl,
      vegType: itemForm.vegType,
      available: itemForm.available,
      soldOut: itemForm.soldOut,
      popular: itemForm.popular,
      prepTimeMin: itemForm.prepTimeMin,
      variants,
      addons,
    });
    setShowItemModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#1C1917]">Menu & Categories</h2>
          <p className="text-xs text-[#57534E]">{categories.length} categories · {items.length} food items</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setCatForm({ id: '', name: '', description: '', sortOrder: categories.length + 1, active: true });
              setShowCatModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#EAE5E2] rounded-lg hover:bg-[#FAF8F6] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Category
          </button>
          <button
            onClick={openNewItem}
            disabled={categories.length === 0}
            style={{ backgroundColor: brand }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Food Item
          </button>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setSelectedCat('all')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer border ${
            selectedCat === 'all' ? 'bg-[#1C1917] text-white border-[#1C1917]' : 'bg-white border-[#EAE5E2] text-[#57534E]'
          }`}
        >
          All ({items.length})
        </button>
        {categories.map((cat) => (
          <div key={cat.id} className="inline-flex items-center gap-1 bg-white border border-[#EAE5E2] rounded-lg pr-1">
            <button
              onClick={() => setSelectedCat(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer rounded-l-lg ${
                selectedCat === cat.id ? 'bg-[#1C1917] text-white' : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {cat.name}
            </button>
            <button
              onClick={() => {
                setCatForm({ id: cat.id, name: cat.name, description: cat.description || '', sortOrder: cat.sortOrder, active: cat.active });
                setShowCatModal(true);
              }}
              className="p-1 text-[#A8A29E] hover:text-[#1C1917] cursor-pointer"
              title="Edit Category"
            >
              <Pencil className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      {/* Items Grid */}
      {filteredItems.length === 0 ? (
        <div className="bg-white border border-[#EAE5E2] rounded-xl p-10 text-center text-sm text-[#57534E]">
          No food items yet in this category. Click Add Food Item to build your menu.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const img = safeUrl(item.imageUrl);
            const cat = categories.find((c) => c.id === item.categoryId);
            return (
              <div key={item.id} className="bg-white border border-[#EAE5E2] rounded-xl overflow-hidden flex flex-col">
                <div className="h-36 bg-[#FAF8F6] relative overflow-hidden">
                  {img ? (
                    <img src={img} alt={item.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#A8A29E]">
                      <UtensilsCrossed className="w-8 h-8" />
                    </div>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-[#57534E]">
                      {cat?.name || 'Menu'} · {item.vegType} {item.popular ? '· Popular' : ''} {item.soldOut ? '· Sold Out' : ''}
                    </p>
                    <h3 className="font-display font-bold text-sm text-[#1C1917] mt-0.5">{item.name}</h3>
                    {item.description && <p className="text-xs text-[#57534E] line-clamp-2 mt-1">{item.description}</p>}
                  </div>
                  <div className="pt-3 border-t border-[#EAE5E2] flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold tabular-nums">{formatCurrency(item.price, currency)}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => void saveMenuItem(restaurant.restaurantId, { ...item, soldOut: !item.soldOut })}
                        className={`px-2 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                          item.soldOut ? 'bg-[#F9EFEF] text-[#9E1B22] border-[#9E1B22]/30' : 'border-[#EAE5E2] text-[#57534E]'
                        }`}
                      >
                        {item.soldOut ? 'Sold Out' : 'In Stock'}
                      </button>
                      <button onClick={() => openEditItem(item)} className="p-1.5 text-[#57534E] hover:text-[#1C1917] cursor-pointer">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => void deleteMenuItem(restaurant.restaurantId, item.id)} className="p-1.5 text-[#57534E] hover:text-[#9E1B22] cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Category Modal */}
      {showCatModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveCategory} className="bg-white border border-[#EAE5E2] rounded-xl p-6 max-w-sm w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">{catForm.id ? 'Edit Category' : 'Add Category'}</h3>
              <button type="button" onClick={() => setShowCatModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="Category Name (e.g. Starters)" value={catForm.name} onChange={(e) => setCatForm((p) => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <input placeholder="Description (optional)" value={catForm.description} onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <input type="number" min={0} placeholder="Display Order" value={catForm.sortOrder} onChange={(e) => setCatForm((p) => ({ ...p, sortOrder: Number(e.target.value) }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <div className="flex items-center justify-between gap-2">
              {catForm.id && (
                <button
                  type="button"
                  onClick={async () => {
                    await deleteCategory(restaurant.restaurantId, catForm.id);
                    setShowCatModal(false);
                  }}
                  className="px-3 py-2 text-xs text-[#9E1B22] font-medium cursor-pointer"
                >
                  Delete
                </button>
              )}
              <button type="submit" style={{ backgroundColor: brand }} className="ml-auto px-5 py-2 text-white text-sm font-semibold rounded-lg cursor-pointer">
                Save Category
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Food Item Modal */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveItem} className="bg-white border border-[#EAE5E2] rounded-xl p-6 max-w-lg w-full space-y-3.5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">{itemForm.id ? 'Edit Food Item' : 'Add Food Item'}</h3>
              <button type="button" onClick={() => setShowItemModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select required value={itemForm.categoryId} onChange={(e) => setItemForm((p) => ({ ...p, categoryId: e.target.value }))} className="px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm bg-white">
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={itemForm.vegType} onChange={(e) => setItemForm((p) => ({ ...p, vegType: e.target.value as 'veg' | 'non-veg' | 'egg' | 'vegan' }))} className="px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm bg-white">
                <option value="veg">Vegetarian</option>
                <option value="non-veg">Non-Vegetarian</option>
                <option value="egg">Egg</option>
                <option value="vegan">Vegan</option>
              </select>
            </div>
            <input required placeholder="Item Name" value={itemForm.name} onChange={(e) => setItemForm((p) => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <textarea rows={2} placeholder="Description" value={itemForm.description} onChange={(e) => setItemForm((p) => ({ ...p, description: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <input required type="number" min={0} step="0.01" placeholder="Price" value={itemForm.price} onChange={(e) => setItemForm((p) => ({ ...p, price: Number(e.target.value) }))} className="px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
              <input type="number" min={1} placeholder="Prep Time (min)" value={itemForm.prepTimeMin} onChange={(e) => setItemForm((p) => ({ ...p, prepTimeMin: Number(e.target.value) }))} className="px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            </div>
            <input placeholder="Image URL (optional)" value={itemForm.imageUrl} onChange={(e) => setItemForm((p) => ({ ...p, imageUrl: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <input placeholder="Variants (e.g. Regular:0, Large:120)" value={itemForm.variantsText} onChange={(e) => setItemForm((p) => ({ ...p, variantsText: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <input placeholder="Add-ons (e.g. Extra Cheese:50, Dip:25)" value={itemForm.addonsText} onChange={(e) => setItemForm((p) => ({ ...p, addonsText: e.target.value }))} className="w-full px-3 py-2 border border-[#EAE5E2] rounded-lg text-sm" />
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={itemForm.available} onChange={(e) => setItemForm((p) => ({ ...p, available: e.target.checked }))} className="accent-[#9E1B22]" /> Visible</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={itemForm.popular} onChange={(e) => setItemForm((p) => ({ ...p, popular: e.target.checked }))} className="accent-[#9E1B22]" /> Popular</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={itemForm.soldOut} onChange={(e) => setItemForm((p) => ({ ...p, soldOut: e.target.checked }))} className="accent-[#9E1B22]" /> Sold Out</label>
            </div>
            <button type="submit" style={{ backgroundColor: brand }} className="w-full py-2.5 text-white text-sm font-semibold rounded-lg cursor-pointer">
              Save Food Item
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
