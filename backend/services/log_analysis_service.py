from __future__ import annotations

import os
import re
import tempfile
from dataclasses import dataclass
from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional, Sequence

import google.generativeai as genai
from sqlalchemy.orm import Session

from core.settings import settings
from db.models import DeviceLog, LogAnalysisResult


class LogLevel(str, Enum):
    """
    NetMapper içi log seviyeleriyle hizalı AI analiz seviye modeli.
    """

    INFO = "INFO"
    WARNING = "WARNING"
    ERROR = "ERROR"
    CRITICAL = "CRITICAL"


@dataclass
class LogEntry:
    """
    AI analizi için normalize edilmiş tekil log kaydı.
    """

    timestamp: datetime
    switch_name: str
    level: LogLevel
    category: str
    message: str
    raw_line: str

    def to_dict(self) -> Dict[str, Any]:
        return {
            "timestamp": self.timestamp.isoformat(),
            "switch_name": self.switch_name,
            "level": self.level.value,
            "category": self.category,
            "message": self.message,
            "raw_line": self.raw_line,
        }


class BaseLogParser:
    """
    Dosya veya veritabanı kaynaklı tüm log parser'ları için ortak yardımcı fonksiyonlar.
    """

    def __init__(self) -> None:
        self.entries: List[LogEntry] = []

    # ---- İstatistikler -------------------------------------------------

    def get_statistics(self) -> Dict[str, Any]:
        if not self.entries:
            return {
                "total_entries": 0,
                "by_level": {},
                "by_category": {},
                "time_span": None,
            }

        by_level: Dict[str, int] = {}
        by_category: Dict[str, int] = {}

        for entry in self.entries:
            level = entry.level.value
            by_level[level] = by_level.get(level, 0) + 1

            category = entry.category
            by_category[category] = by_category.get(category, 0) + 1

        timestamps = [entry.timestamp for entry in self.entries]
        start_ts = min(timestamps)
        end_ts = max(timestamps)

        time_span = {
            "start": start_ts.isoformat(),
            "end": end_ts.isoformat(),
            "duration_days": (end_ts - start_ts).days + 1,
        }

        return {
            "total_entries": len(self.entries),
            "by_level": by_level,
            "by_category": by_category,
            "time_span": time_span,
        }

    def get_entries_by_level(self, level: LogLevel) -> List[LogEntry]:
        return [entry for entry in self.entries if entry.level == level]

    def get_entries_by_category(self, category: str) -> List[LogEntry]:
        return [entry for entry in self.entries if entry.category == category]

    def get_critical_entries(self) -> List[LogEntry]:
        # Hem ERROR hem de CRITICAL seviyelerini kritik kabul et
        return [
            entry
            for entry in self.entries
            if entry.level in (LogLevel.ERROR, LogLevel.CRITICAL)
        ]

    def get_warning_entries(self) -> List[LogEntry]:
        return self.get_entries_by_level(LogLevel.WARNING)

    # ---- AI için formatlama --------------------------------------------

    def format_for_ai(self, max_entries: int = 500) -> str:
        """
        AI analizi için logları okunabilir bir forma sokar.
        Fazla kaydı keserek zaman aşımını önler.
        """
        if not self.entries:
            return "Hiç log girdisi bulunamadı."

        stats = self.get_statistics()
        time_span = stats.get("time_span") or {}

        lines: List[str] = []
        lines.append("=== SWITCH LOG ANALYSIS ===\n")
        lines.append(f"Total entries: {stats.get('total_entries', 0)}\n")
        if time_span:
            lines.append(
                f"Time span: {time_span.get('start')} to {time_span.get('end')}\n\n"
            )

        # Öncelikli seviyeler
        error_like = [
            e for e in self.entries if e.level in (LogLevel.ERROR, LogLevel.CRITICAL)
        ]
        warn_entries = [e for e in self.entries if e.level == LogLevel.WARNING]
        info_entries = [e for e in self.entries if e.level == LogLevel.INFO]

        selected_entries: List[LogEntry] = []

        # Her zaman tüm kritikleri (makul bir üst limit ile) ekle
        selected_entries.extend(error_like[:200])

        # Uyarıları ekle (limitli)
        selected_entries.extend(warn_entries[:200])

        remaining = max_entries - len(selected_entries)
        if remaining > 0:
            selected_entries.extend(info_entries[:remaining])

        selected_entries.sort(key=lambda x: x.timestamp)

        current_date: Optional[datetime.date] = None
        for entry in selected_entries:
            entry_date = entry.timestamp.date()
            if entry_date != current_date:
                current_date = entry_date
                lines.append(f"\n--- {current_date} ---\n")

            lines.append(
                f"{entry.timestamp.strftime('%H:%M:%S')} "
                f"[{entry.level.value}] {entry.category}: {entry.message}\n"
            )

        if len(self.entries) > max_entries:
            lines.append(
                f"\n[NOT: Toplam {len(self.entries)} kayıttan "
                f"{len(selected_entries)} tanesi gösterilmiştir. "
                f"Öncelik ERROR/CRITICAL ve WARNING kayıtlarındadır.]\n"
            )

        return "".join(lines)


class FileLogParser(BaseLogParser):
    """
    Dışarıdan yüklenen düz metin log dosyası için parser.

    Orijinal log-analiz projesindeki format:
    YYYY-MM-DDTHH:MM:SS.mmm switch_name LEVEL CATEGORY: message
    """

    LOG_PATTERN = re.compile(
        r"(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3})\s+"
        r"(\S+)\s+"
        r"(INFO|WARN|WARNING|ERROR|CRITICAL)\s+"
        r"(\S+):\s+"
        r"(.*)"
    )

    def __init__(self, log_file_path: str) -> None:
        super().__init__()
        self.log_file_path = log_file_path

    def parse(self) -> List[LogEntry]:
        try:
            with open(self.log_file_path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue

                    entry = self._parse_line(line)
                    if entry:
                        self.entries.append(entry)
        except FileNotFoundError:
            raise FileNotFoundError(f"Log file not found: {self.log_file_path}")
        except Exception as exc:  # pragma: no cover - defansif
            raise Exception(f"Error parsing log file: {exc}") from exc

        return self.entries

    def _parse_line(self, line: str) -> Optional[LogEntry]:
        match = self.LOG_PATTERN.match(line)
        if not match:
            return None

        timestamp_str, switch_name, level_str, category, message = match.groups()

        try:
            timestamp = datetime.fromisoformat(timestamp_str)
        except ValueError:
            return None

        level_str = level_str.upper()
        if level_str == "WARN":
            level_str = "WARNING"

        try:
            level = LogLevel(level_str)
        except ValueError:
            level = LogLevel.INFO

        return LogEntry(
            timestamp=timestamp,
            switch_name=switch_name,
            level=level,
            category=category,
            message=message,
            raw_line=line,
        )


class DeviceLogParser(BaseLogParser):
    """
    Veritabanındaki DeviceLog kayıtlarını AI analizi için normalize eder.
    """

    def __init__(self, device_logs: Sequence[DeviceLog]) -> None:
        super().__init__()
        for log in device_logs:
            if not log.timestamp:
                continue

            level_str = (log.severity or "INFO").upper()
            if level_str == "WARN":
                level_str = "WARNING"

            try:
                level = LogLevel(level_str)
            except ValueError:
                level = LogLevel.INFO

            category = log.category or "UNKNOWN"
            message = log.message or ""
            switch_name = log.hostname or log.device_ip or "unknown"
            raw_line = log.raw or log.message or ""

            self.entries.append(
                LogEntry(
                    timestamp=log.timestamp,
                    switch_name=str(switch_name),
                    level=level,
                    category=str(category),
                    message=str(message),
                    raw_line=str(raw_line),
                )
            )


class GeminiAnalyzer:
    """
    Google Gemini API kullanarak log analizi yapar.
    """

    def __init__(self) -> None:
        api_key = settings.GEMINI_API_KEY
        if not api_key:
            raise ValueError(
                "GEMINI_API_KEY tanımlı değil. Lütfen backend .env dosyanıza "
                "GEMINI_API_KEY değerini ekleyin."
            )

        genai.configure(api_key=api_key)
        model_name = settings.GEMINI_MODEL or "gemini-2.5-flash"
        self.model = genai.GenerativeModel(model_name)

    def analyze(self, log_parser: BaseLogParser) -> Dict[str, Any]:
        if not log_parser.entries:
            return {
                "summary": "Analiz edilecek log kaydı bulunamadı.",
                "critical_issues": [],
                "warnings": [],
                "recommendations": [],
                "trends": "",
            }

        formatted_logs = log_parser.format_for_ai()
        stats = log_parser.get_statistics()

        prompt = self._create_analysis_prompt(formatted_logs, stats)

        try:
            response = self.model.generate_content(prompt)
            analysis_text = getattr(response, "text", None) or str(response)
            return self._parse_ai_response(analysis_text)
        except Exception as exc:  # pragma: no cover - dış servis
            raise Exception(f"Error during AI analysis: {exc}") from exc

    @staticmethod
    def _create_analysis_prompt(formatted_logs: str, stats: Dict[str, Any]) -> str:
        # İçeriği makul bir uzunlukla sınırla
        if len(formatted_logs) > 15000:
            formatted_logs = (
                formatted_logs[:15000]
                + "\n\n[NOT: Log içeriği kısaltılmıştır, sadece önemli kısımlar gösterilmiştir.]"
            )

        time_span = stats.get("time_span") or {}

        return (
            "Sen bir network switch ve güvenlik log analizi uzmanısın. "
            "Aşağıdaki log kayıtlarını analiz et ve kısa, öz bir rapor hazırla.\n\n"
            "LOG İSTATİSTİKLERİ:\n"
            f"- Toplam kayıt sayısı: {stats.get('total_entries', 0)}\n"
            f"- Zaman aralığı: {time_span.get('start')} - {time_span.get('end')}\n"
            f"- Log seviyeleri: {stats.get('by_level')}\n"
            f"- Kategoriler: {stats.get('by_category')}\n\n"
            "LOG İÇERİĞİ:\n"
            f"{formatted_logs}\n\n"
            "LÜTFEN ŞU FORMATTA KISA VE ÖZ BİR ANALİZ YAP (her bölüm maksimum 3-4 cümle):\n\n"
            "1. ÖZET:\n"
            "   - Genel durum değerlendirmesi (2-3 cümle)\n"
            "   - Genel sağlık durumu (İyi/Orta/Kötü)\n"
            "   - En önemli bulgular\n\n"
            "2. KRİTİK SORUNLAR (ERROR/CRITICAL seviyeleri):\n"
            "   - En önemli 3-5 kritik sorunu listeleyin\n"
            "   - Her biri için kısa açıklama ve çözüm önerisi\n\n"
            "3. UYARILAR (WARNING seviyesi):\n"
            "   - En önemli 3-5 uyarıyı listeleyin\n"
            "   - Kısa açıklama ve önleyici öneriler\n\n"
            "4. TREND ANALİZİ:\n"
            "   - Tekrarlayan sorunlar (2-3 cümle)\n"
            "   - Dikkat çeken desenler\n\n"
            "5. ÖNERİLER:\n"
            "   - En önemli 5-7 öneri (her biri 1 cümle)\n\n"
            "LÜTFEN TÜRKÇE YANIT VER, KISA VE ÖZ OL, "
            "gereksiz detaydan kaçın ve çözüm odaklı ol."
        )

    @staticmethod
    def _parse_ai_response(response_text: str) -> Dict[str, Any]:
        """
        Gemini çıktısını bölümlere ayırıp temel bir yapılandırma uygular.
        """
        sections: Dict[str, Any] = {
            "summary": "",
            "critical_issues": [],
            "warnings": [],
            "trends": "",
            "recommendations": [],
            "category_analysis": {},
        }

        lines = response_text.split("\n")
        current_section: Optional[str] = None
        current_content: List[str] = []

        def _flush_section() -> None:
            nonlocal current_section, current_content, sections
            if not current_section or not current_content:
                return
            if current_section in ("critical_issues", "warnings", "recommendations"):
                sections[current_section] = current_content
            else:
                sections[current_section] = "\n".join(current_content)

        for raw_line in lines:
            line = raw_line.strip()
            if not line:
                continue

            upper = line.upper()
            if "ÖZET" in upper or line.startswith("1."):
                _flush_section()
                current_section = "summary"
                current_content = []
            elif "KRİTİK" in upper or line.startswith("2."):
                _flush_section()
                current_section = "critical_issues"
                current_content = []
            elif "UYARI" in upper or line.startswith("3."):
                _flush_section()
                current_section = "warnings"
                current_content = []
            elif "TREND" in upper or line.startswith("4."):
                _flush_section()
                current_section = "trends"
                current_content = []
            elif "ÖNERİ" in upper or line.startswith("5."):
                _flush_section()
                current_section = "recommendations"
                current_content = []
            else:
                if current_section in ("critical_issues", "warnings", "recommendations"):
                    if line.startswith(("-", "•")) or (
                        line[:1].isdigit() and line[1:2] in {".", ")"}
                    ):
                        # Liste maddesi
                        cleaned = line.lstrip("-• ").lstrip("0123456789. )")
                        current_content.append(cleaned.strip())
                    else:
                        current_content.append(line)
                else:
                    current_content.append(line)

        _flush_section()

        if not sections["summary"]:
            sections["summary"] = response_text

        sections["raw_response"] = response_text
        return sections


class FeedbackGenerator:
    """
    AI analiz sonucunu son kullanıcıya uygun, özet bir yapıya dönüştürür.
    """

    def __init__(self, log_parser: BaseLogParser, analysis_result: Dict[str, Any]):
        self.log_parser = log_parser
        self.analysis_result = analysis_result
        self.stats = log_parser.get_statistics()

    def generate_feedback(self) -> Dict[str, Any]:
        feedback: Dict[str, Any] = {
            "overview": self._generate_overview(),
            "critical_issues": self._generate_critical_issues(),
            "warnings": self._generate_warnings(),
            "statistics": self.stats,
            "trends": self.analysis_result.get("trends", ""),
            "recommendations": self._generate_recommendations(),
            "health_score": self._calculate_health_score(),
        }
        return feedback

    def _generate_overview(self) -> Dict[str, Any]:
        total_errors = len(self.log_parser.get_critical_entries())
        total_warnings = len(self.log_parser.get_warning_entries())
        total_info = len(self.log_parser.get_entries_by_level(LogLevel.INFO))

        return {
            "summary": self.analysis_result.get(
                "summary", "AI log analizi tamamlandı."
            ),
            "total_entries": self.stats.get("total_entries", 0),
            "error_count": total_errors,
            "warning_count": total_warnings,
            "info_count": total_info,
            "time_span": self.stats.get("time_span"),
        }

    def _group_by_category(
        self, entries: Sequence[LogEntry]
    ) -> Dict[str, List[LogEntry]]:
        by_category: Dict[str, List[LogEntry]] = {}
        for entry in entries:
            by_category.setdefault(entry.category, []).append(entry)
        return by_category

    def _generate_critical_issues(self) -> List[Dict[str, Any]]:
        critical_entries = self.log_parser.get_critical_entries()
        issues: List[Dict[str, Any]] = []
        if not critical_entries:
            return issues

        by_category = self._group_by_category(critical_entries)
        descriptions = self.analysis_result.get("critical_issues", [])
        if isinstance(descriptions, str):
            descriptions = [descriptions]

        for category, entries in by_category.items():
            issues.append(
                {
                    "category": category,
                    "count": len(entries),
                    "description": descriptions,
                    "entries": [e.to_dict() for e in entries[:5]],
                }
            )
        return issues

    def _generate_warnings(self) -> List[Dict[str, Any]]:
        warning_entries = self.log_parser.get_warning_entries()
        warnings: List[Dict[str, Any]] = []
        if not warning_entries:
            return warnings

        by_category = self._group_by_category(warning_entries)
        descriptions = self.analysis_result.get("warnings", [])
        if isinstance(descriptions, str):
            descriptions = [descriptions]

        for category, entries in by_category.items():
            warnings.append(
                {
                    "category": category,
                    "count": len(entries),
                    "description": descriptions,
                    "entries": [e.to_dict() for e in entries[:5]],
                }
            )
        return warnings

    def _generate_recommendations(self) -> List[str]:
        recommendations = self.analysis_result.get("recommendations", [])
        if isinstance(recommendations, str):
            return [
                r.strip() for r in recommendations.split("\n") if r.strip()
            ]
        if isinstance(recommendations, list):
            return [str(r).strip() for r in recommendations if str(r).strip()]
        return []

    def _calculate_health_score(self) -> int:
        total_entries = self.stats.get("total_entries", 0)
        if total_entries == 0:
            return 100

        error_count = len(self.log_parser.get_critical_entries())
        warning_count = len(self.log_parser.get_warning_entries())

        # Basit, anlaşılır bir skor: 100 - (hatalar * 10) - (uyarılar * 2)
        score = 100
        score -= min(error_count * 10, 60)
        score -= min(warning_count * 2, 30)
        return max(0, min(100, score))


# ---- Yüksek seviye yardımcı fonksiyonlar -------------------------------


def analyze_device_logs(device_logs: Sequence[DeviceLog]) -> Dict[str, Any]:
    """
    Veritabanından gelen DeviceLog kayıtları üzerinde AI analizi yapar.
    """
    parser = DeviceLogParser(device_logs)
    analyzer = GeminiAnalyzer()
    analysis_result = analyzer.analyze(parser)
    feedback_gen = FeedbackGenerator(parser, analysis_result)
    feedback = feedback_gen.generate_feedback()
    feedback["raw_analysis"] = analysis_result.get("raw_response", "")

    return {
        "statistics": parser.get_statistics(),
        "analysis": analysis_result,
        "feedback": feedback,
    }


def analyze_log_file_path(log_file_path: str) -> Dict[str, Any]:
    """
    Dosya yolundan logları okuyup AI analizi yapar.
    """
    parser = FileLogParser(log_file_path)
    entries = parser.parse()
    if not entries:
        raise ValueError("Log dosyasında geçerli bir kayıt bulunamadı.")

    analyzer = GeminiAnalyzer()
    analysis_result = analyzer.analyze(parser)
    feedback_gen = FeedbackGenerator(parser, analysis_result)
    feedback = feedback_gen.generate_feedback()
    feedback["raw_analysis"] = analysis_result.get("raw_response", "")

    return {
        "statistics": parser.get_statistics(),
        "analysis": analysis_result,
        "feedback": feedback,
    }


def save_upload_to_temp(upload_file) -> str:
    """
    FastAPI UploadFile nesnesini güvenli bir geçici dosyaya kaydeder
    ve dosya yolunu döndürür.
    """
    filename = os.path.basename(upload_file.filename or "upload.log")
    tmp_path = os.path.join(
        tempfile.gettempdir(),
        f"log_analysis_{os.getpid()}_{filename}",
    )

    with open(tmp_path, "wb") as out_f:
        # UploadFile.file, SpooledTemporaryFile benzeri bir akıştır
        upload_file.file.seek(0)
        out_f.write(upload_file.file.read())

    return tmp_path


def persist_analysis_result(
    db: Session,
    *,
    organization_id: int,
    user_id: Optional[int],
    source_type: str,
    source_params: Optional[Dict[str, Any]],
    file_name: Optional[str],
    result: Dict[str, Any],
) -> LogAnalysisResult:
    """
    Hesaplanan analiz sonucunu veritabanına kaydeder.
    """
    obj = LogAnalysisResult(
        organization_id=organization_id,
        user_id=user_id,
        source_type=source_type,
        source_params=source_params or {},
        file_name=file_name,
        statistics=result["statistics"],
        analysis=result["analysis"],
        feedback=result["feedback"],
    )

    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


