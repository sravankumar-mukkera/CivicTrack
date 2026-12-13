from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response


class IssuePagination(PageNumberPagination):
    page_size = 5
    page_size_query_param = 'page_size'
    max_page_size = 100

    def get_page_size(self, request):
        if self.page_size_query_param and self.page_size_query_param in request.query_params:
            return super().get_page_size(request)
        if 'pagesize' in request.query_params:
            try:
                value = int(request.query_params['pagesize'])
                if value > 0:
                    return min(value, self.max_page_size)
            except (TypeError, ValueError):
                pass
        return self.page_size

    def get_paginated_response(self, data):
        return Response({
            'count': self.page.paginator.count,
            'total_pages': self.page.paginator.num_pages,
            'next': self.get_next_link(),
            'previous': self.get_previous_link(),
            'results': data,
        })
