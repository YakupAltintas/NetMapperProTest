export const formatUptime = (uptimeStr: string | null | undefined): string => {
    if (!uptimeStr) return "-";
    
    // Eğer sadece sayı ise (SNMP TimeTicks - saniyenin 100'de biri)
    if (/^\d+$/.test(uptimeStr)) {
      const totalSeconds = parseInt(uptimeStr) / 100;
      const days = Math.floor(totalSeconds / 86400);
      const hours = Math.floor((totalSeconds % 86400) / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      
      let parts: string[] = [];
      if (days > 0) parts.push(`${days} Gün`);
      if (hours > 0) parts.push(`${hours} Saat`);
      if (minutes > 0) parts.push(`${minutes} Dakika`);
      
      if (parts.length === 0) return "< 1 Dakika";
      return parts.join(', ');
    }
    
    // Eğer string formatındaysa (örn: "12 days, 10:00:00.00")
    if (typeof uptimeStr === 'string') {
        return uptimeStr
          .replace(/days?,?/gi, 'Gün')
          .replace(/hours?,?/gi, 'Saat')
          .replace(/minutes?,?/gi, 'Dakika')
          .replace(/\.\d+$/, '') // Milisaniyeleri temizle
          .trim();
    }
  
    return uptimeStr;
};
  
export const formatDescription = (desc: string | null | undefined): string => {
    if (!desc) return "-";
    // Gereksiz boşlukları temizle
    let formatted = desc.trim();
    
    // Çok uzun teknik açıklamaları (örn Linux kernel versiyonu vs) daha okunabilir hale getir
    // Örn: "Linux device 5.10.0 ... #1 SMP ..." -> Satırlara bölünebilir veya temizlenebilir.
    // Şimdilik sadece temizleyip döndürüyoruz, ama UI'da gösterirken stil verilebilir.
    return formatted;
};

